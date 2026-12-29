import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  BookmarkPlus,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Dumbbell,
  Edit3,
  Film,
  Home,
  Link2,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  Repeat,
  Search,
  Send,
  Stethoscope,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { ExerciseVideoList, ExerciseVideoPlayer } from '../shared/ExerciseVideoPlayer';
import {
  RoutineTimeOfDayBadge,
  RoutineTimeOfDayIcon,
} from '../shared/RoutineTimeOfDayBadge';
import {
  QuickSendRoutineModal,
  type QuickSendRoutineSource,
} from './QuickSendRoutineModal';
import { useClinicalStore } from '../../context/ClinicalStoreContext';
import type {
  Appointment,
  ExerciseLocation,
  ExerciseScheduleMode,
  ExerciseVideoAttachment,
  Patient,
  PrescribedExercise,
  RoutineTimeOfDay,
  SavedRoutineExerciseItem,
  SavedRoutineTemplate,
} from '../../types/clinical';
import {
  MAX_VIDEOS_PER_EXERCISE,
  ROUTINE_TIME_OF_DAY_OPTIONS,
  addDaysIso,
  buildExercisesByDateMap,
  buildMonthlyCalendarGrid,
  formatClinicalSaveError,
  formatFullDateEs,
  formatIsoDate,
  formatMonthYearEs,
  formatShortDateEs,
  getBlockedSessionDatesForPatient,
  getExerciseVideos,
  groupExercisesIntoRoutines,
  isValidHttpsVideoUrl,
  sanitizeScheduledDates,
  toggleExerciseScheduledDate,
  validateExerciseInput,
  type ExerciseRoutineGroup,
} from '../../utils/clinicalMath';
import {
  cloneCloudJumpVideo,
  prepareAndUploadJumpVideo,
  resolveExternalVideoPlayback,
} from '../../utils/jumpVideoStorage';

interface PatientExercisesTabProps {
  patient: Patient;
  exercises: PrescribedExercise[];
  appointments: Appointment[];
  onAddExercise: (
    data: Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>,
  ) => Promise<void>;
  onUpdateExercise: (
    exerciseId: string,
    patch: Partial<Omit<PrescribedExercise, 'id' | 'patientId' | 'kinesiologistId' | 'createdAt' | 'updatedAt'>>,
  ) => Promise<void>;
  onDeleteExercise?: (exerciseId: string) => Promise<void>;
}

type VideoInputMode = 'none' | 'url' | 'mp4';

interface ExerciseVideoDraft {
  localKey: string;
  id: string;
  label: string;
  mode: 'url' | 'mp4';
  videoUrl: string;
  videoId: string;
  videoName: string;
  uploading: boolean;
  uploadStatus: string;
  uploadProgress: number;
  uploadError: string | null;
}

interface ExerciseDraft {
  localKey: string;
  existingId?: string;
  title: string;
  category: string;
  sets: string;
  reps: string;
  restSeconds: string;
  load: string;
  tips: string;
  caution: string;
  videos: ExerciseVideoDraft[];
}

const WEEKDAY_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

function locationChipClasses(location: ExerciseLocation): string {
  if (location === 'Casa') {
    return 'bg-teal-50 text-[#0F766E] border-teal-200/80';
  }
  if (location === 'Gimnasio') {
    return 'bg-slate-100 text-[#18181B] border-slate-200';
  }
  return 'bg-sky-50 text-[#0369A1] border-sky-200/80';
}

function makeDraftKey(): string {
  return `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeVideoId(): string {
  return `vid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyExerciseDraft(): ExerciseDraft {
  return {
    localKey: makeDraftKey(),
    title: '',
    category: 'Rehabilitación',
    sets: '3',
    reps: '12 reps',
    restSeconds: '60',
    load: 'Peso corporal',
    tips: '',
    caution: '',
    videos: [],
  };
}

function getProviderLabel(rawUrl: string): string | null {
  const playback = resolveExternalVideoPlayback(rawUrl);
  if (!playback) return null;
  return playback.kind === 'embed' ? playback.provider : 'Video URL';
}

function generateWeekdayPresetDates(
  startIso: string,
  allowedJsWeekdays: number[], // 0=Sun..6=Sat
  daysSpan: number,
): string[] {
  const result: string[] = [];
  for (let offset = 0; offset < daysSpan; offset += 1) {
    const iso = addDaysIso(startIso, offset);
    const [y, m, d] = iso.split('-').map(Number);
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    if (allowedJsWeekdays.includes(weekday)) {
      result.push(iso);
    }
  }
  return result;
}

export function PatientExercisesTab({
  patient,
  exercises,
  appointments,
  onAddExercise,
  onUpdateExercise,
  onDeleteExercise,
}: PatientExercisesTabProps) {
  const {
    patients,
    routineTemplates,
    saveRoutineTemplate,
    deleteRoutineTemplate,
    sendRoutineToPatient,
  } = useClinicalStore();

  const todayIso = useMemo(() => formatIsoDate(new Date()), []);
  const [todayYear, todayMonth] = useMemo(() => {
    const [y, m] = todayIso.split('-').map(Number);
    return [y, m - 1];
  }, [todayIso]);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth);
  const [openDayIso, setOpenDayIso] = useState<string | null>(null);

  // Routine list UI state
  const [expandedRoutineKeys, setExpandedRoutineKeys] = useState<Record<string, boolean>>({});
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [busyRoutineKey, setBusyRoutineKey] = useState<string | null>(null);
  const [savedLibraryKeys, setSavedLibraryKeys] = useState<Record<string, boolean>>({});
  const [savingLibraryKey, setSavingLibraryKey] = useState<string | null>(null);

  // Saved Routine Library & Quick-Send state
  const [showLibrary, setShowLibrary] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [confirmDeleteTemplateId, setConfirmDeleteTemplateId] = useState<string | null>(null);
  const [quickSendState, setQuickSendState] = useState<{
    source: QuickSendRoutineSource;
    initialDate?: string;
  } | null>(null);

  // Routine Builder form state
  const builderRef = useRef<HTMLFormElement | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [editingOriginalIds, setEditingOriginalIds] = useState<string[]>([]);
  const [builderSourcePatientId, setBuilderSourcePatientId] = useState<string | undefined>(
    undefined,
  );
  const [routineTitle, setRoutineTitle] = useState('');
  const [routineLocation, setRoutineLocation] = useState<ExerciseLocation>('Casa');
  const [routineTimeOfDay, setRoutineTimeOfDay] = useState<RoutineTimeOfDay>('Libre');
  const [saveToLibraryOnSubmit, setSaveToLibraryOnSubmit] = useState(true);
  const [scheduleMode, setScheduleMode] = useState<ExerciseScheduleMode>('dates');
  const [dailyStartDate, setDailyStartDate] = useState(todayIso);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [dateInput, setDateInput] = useState(todayIso);

  // Routine-level video state
  const [routineVideoMode, setRoutineVideoMode] = useState<VideoInputMode>('none');
  const [routineVideoUrl, setRoutineVideoUrl] = useState('');
  const [routineVideoId, setRoutineVideoId] = useState('');
  const [routineVideoName, setRoutineVideoName] = useState('');
  const [routineVideoUploading, setRoutineVideoUploading] = useState(false);
  const [routineVideoStatus, setRoutineVideoStatus] = useState('');
  const [routineVideoProgress, setRoutineVideoProgress] = useState(0);
  const [routineVideoError, setRoutineVideoError] = useState<string | null>(null);

  // Unlimited exercises inside routine
  const [drafts, setDrafts] = useState<ExerciseDraft[]>([createEmptyExerciseDraft()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const activeExercises = useMemo(() => exercises.filter((ex) => ex.active), [exercises]);
  const allRoutineGroups = useMemo(() => groupExercisesIntoRoutines(exercises), [exercises]);
  const filteredTemplates = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return routineTemplates;
    return routineTemplates.filter(
      (tpl) =>
        tpl.title.toLowerCase().includes(q) ||
        tpl.location.toLowerCase().includes(q) ||
        (tpl.timeOfDay ?? '').toLowerCase().includes(q) ||
        tpl.exercises.some((ex) => ex.title.toLowerCase().includes(q)),
    );
  }, [routineTemplates, librarySearch]);

  useEffect(() => {
    setOpenDayIso(null);
    setShowBuilder(false);
    setEditingRoutineId(null);
    setConfirmDeleteKey(null);
    setQuickSendState(null);
  }, [patient.id]);

  // Close day detail dialog on Escape
  useEffect(() => {
    if (!openDayIso) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDayIso(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDayIso]);

  // Non-cancelled kinesiology sessions for this patient (informational only; never blocks exercises)
  const kineSessionsByDate = useMemo(
    () => getBlockedSessionDatesForPatient(appointments, patient.id),
    [appointments, patient.id],
  );
  const kineDatesSet = useMemo(
    () => new Set(kineSessionsByDate.keys()),
    [kineSessionsByDate],
  );

  const calendarCells = useMemo(
    () => buildMonthlyCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const visibleCalendarDates = useMemo(() => {
    const dates = calendarCells.map((c) => c.iso);
    if (openDayIso && !dates.includes(openDayIso)) {
      dates.push(openDayIso);
    }
    return dates;
  }, [calendarCells, openDayIso]);

  // Build map supporting BOTH daily routines and specific-date routines (including kine session days)
  const exercisesByDate = useMemo(
    () => buildExercisesByDateMap(exercises, undefined, visibleCalendarDates),
    [exercises, visibleCalendarDates],
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
    setOpenDayIso(todayIso);
  };

  const resetBuilder = (prefillDate?: string) => {
    const initialDate = prefillDate || todayIso;

    setEditingRoutineId(null);
    setEditingOriginalIds([]);
    setBuilderSourcePatientId(undefined);
    setRoutineTitle('');
    setRoutineLocation('Casa');
    setRoutineTimeOfDay('Libre');
    setSaveToLibraryOnSubmit(true);
    setScheduleMode('dates');
    setDailyStartDate(todayIso);
    setSelectedDates(prefillDate ? [prefillDate] : []);
    setDateInput(initialDate);
    setRoutineVideoMode('none');
    setRoutineVideoUrl('');
    setRoutineVideoId('');
    setRoutineVideoName('');
    setRoutineVideoUploading(false);
    setRoutineVideoStatus('');
    setRoutineVideoProgress(0);
    setRoutineVideoError(null);
    setDrafts([createEmptyExerciseDraft()]);
    setFormError(null);
  };

  const openNewRoutineBuilder = (prefillDate?: string) => {
    resetBuilder(prefillDate);
    setShowBuilder(true);
    setOpenDayIso(null);
    window.setTimeout(() => {
      builderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const openEditRoutineBuilder = (group: ExerciseRoutineGroup) => {
    const routineId =
      group.routineId || `rut-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    setEditingRoutineId(routineId);
    setEditingOriginalIds(group.exercises.map((ex) => ex.id));
    setBuilderSourcePatientId(undefined);
    setRoutineTitle(group.routineTitle);
    setRoutineLocation(group.location);
    setRoutineTimeOfDay(group.timeOfDay ?? 'Libre');
    setSaveToLibraryOnSubmit(false);
    setScheduleMode(group.scheduleMode);
    setDailyStartDate(group.dailyStartDate || todayIso);
    setSelectedDates(sanitizeScheduledDates(group.scheduledDates));
    setDateInput(todayIso);

    if (group.routineVideoUrl) {
      setRoutineVideoMode('url');
      setRoutineVideoUrl(group.routineVideoUrl);
      setRoutineVideoId('');
      setRoutineVideoName('');
    } else if (group.routineVideoId) {
      setRoutineVideoMode('mp4');
      setRoutineVideoUrl('');
      setRoutineVideoId(group.routineVideoId);
      setRoutineVideoName(group.routineVideoName || 'rutina.mp4');
    } else {
      setRoutineVideoMode('none');
      setRoutineVideoUrl('');
      setRoutineVideoId('');
      setRoutineVideoName('');
    }
    setRoutineVideoUploading(false);
    setRoutineVideoError(null);

    setDrafts(
      group.exercises.map((ex) => ({
        localKey: makeDraftKey(),
        existingId: ex.id,
        title: ex.title,
        category: ex.category || 'Rehabilitación',
        sets: String(ex.sets),
        reps: ex.reps,
        restSeconds: String(ex.restSeconds),
        load: ex.load || '',
        tips: ex.tips || '',
        caution: ex.caution || '',
        videos: getExerciseVideos(ex).map((v) => ({
          localKey: makeDraftKey(),
          id: v.id || makeVideoId(),
          label: v.label || '',
          mode: v.videoUrl ? 'url' : 'mp4',
          videoUrl: v.videoUrl || '',
          videoId: v.videoId || '',
          videoName: v.videoName || '',
          uploading: false,
          uploadStatus: '',
          uploadProgress: 0,
          uploadError: null,
        })),
      })),
    );
    setFormError(null);
    setShowBuilder(true);
    setOpenDayIso(null);
    window.setTimeout(() => {
      builderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const loadTemplateIntoBuilder = (tpl: SavedRoutineTemplate, prefillDate?: string) => {
    setEditingRoutineId(null);
    setEditingOriginalIds([]);
    setBuilderSourcePatientId(tpl.sourcePatientId);
    setRoutineTitle(tpl.title);
    setRoutineLocation(tpl.location);
    setRoutineTimeOfDay(tpl.timeOfDay ?? 'Libre');
    setSaveToLibraryOnSubmit(false);
    setScheduleMode(prefillDate ? 'dates' : (tpl.scheduleMode ?? 'dates'));
    setDailyStartDate(prefillDate || todayIso);
    setSelectedDates(prefillDate ? [prefillDate] : [todayIso]);
    setDateInput(prefillDate || todayIso);

    if (tpl.routineVideoUrl) {
      setRoutineVideoMode('url');
      setRoutineVideoUrl(tpl.routineVideoUrl);
      setRoutineVideoId('');
      setRoutineVideoName('');
    } else if (tpl.routineVideoId) {
      setRoutineVideoMode('mp4');
      setRoutineVideoUrl('');
      setRoutineVideoId(tpl.routineVideoId);
      setRoutineVideoName(tpl.routineVideoName || 'rutina.mp4');
    } else {
      setRoutineVideoMode('none');
      setRoutineVideoUrl('');
      setRoutineVideoId('');
      setRoutineVideoName('');
    }
    setRoutineVideoUploading(false);
    setRoutineVideoError(null);

    setDrafts(
      tpl.exercises.map((ex) => ({
        localKey: makeDraftKey(),
        title: ex.title,
        category: ex.category || 'Rehabilitación',
        sets: String(ex.sets),
        reps: ex.reps,
        restSeconds: String(ex.restSeconds),
        load: ex.load || '',
        tips: ex.tips || '',
        caution: ex.caution || '',
        videos: (ex.videos ?? []).map((v) => ({
          localKey: makeDraftKey(),
          id: v.id || makeVideoId(),
          label: v.label || '',
          mode: v.videoUrl ? 'url' : 'mp4',
          videoUrl: v.videoUrl || '',
          videoId: v.videoId || '',
          videoName: v.videoName || '',
          uploading: false,
          uploadStatus: '',
          uploadProgress: 0,
          uploadError: null,
        })),
      })),
    );
    setFormError(null);
    setShowLibrary(false);
    setShowBuilder(true);
    setOpenDayIso(null);
    window.setTimeout(() => {
      builderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const buildQuickSendFromGroup = (group: ExerciseRoutineGroup): QuickSendRoutineSource => ({
    title: group.routineTitle,
    location: group.location,
    timeOfDay: group.timeOfDay,
    scheduleMode: group.scheduleMode,
    sourcePatientId: patient.id,
    routineVideoUrl: group.routineVideoUrl,
    routineVideoId: group.routineVideoId,
    routineVideoName: group.routineVideoName,
    exercises: group.exercises.map((ex) => {
      const videos = getExerciseVideos(ex);
      const item: SavedRoutineExerciseItem = {
        title: ex.title,
        category: ex.category || 'Rehabilitación',
        sets: ex.sets,
        reps: ex.reps,
        restSeconds: ex.restSeconds,
        tips: ex.tips || '',
      };
      if (ex.load) item.load = ex.load;
      if (ex.caution) item.caution = ex.caution;
      if (videos.length > 0) item.videos = videos;
      return item;
    }),
  });

  const buildQuickSendFromTemplate = (tpl: SavedRoutineTemplate): QuickSendRoutineSource => ({
    title: tpl.title,
    location: tpl.location,
    timeOfDay: tpl.timeOfDay,
    scheduleMode: tpl.scheduleMode,
    sourcePatientId: tpl.sourcePatientId,
    routineVideoUrl: tpl.routineVideoUrl,
    routineVideoId: tpl.routineVideoId,
    routineVideoName: tpl.routineVideoName,
    exercises: tpl.exercises,
  });

  const handleSaveGroupToLibrary = async (group: ExerciseRoutineGroup) => {
    setSavingLibraryKey(group.key);
    try {
      const source = buildQuickSendFromGroup(group);
      await saveRoutineTemplate({
        sourcePatientId: patient.id,
        title: source.title,
        location: source.location,
        timeOfDay: source.timeOfDay,
        scheduleMode: source.scheduleMode,
        routineVideoUrl: source.routineVideoUrl,
        routineVideoId: source.routineVideoId,
        routineVideoName: source.routineVideoName,
        exercises: source.exercises,
      });
      setSavedLibraryKeys((prev) => ({ ...prev, [group.key]: true }));
      setFormSuccess(
        `Rutina "${source.title}" guardada en tu biblioteca para reenviarla cuando quieras.`,
      );
      window.setTimeout(() => setFormSuccess(null), 4500);
    } catch (err) {
      setFormError(formatClinicalSaveError(err, 'No se pudo guardar en la biblioteca.'));
    } finally {
      setSavingLibraryKey(null);
    }
  };

  const handleQuickSendSubmit = async (
    targetPatientId: string,
    options: {
      routineTitle: string;
      location: ExerciseLocation;
      timeOfDay: RoutineTimeOfDay;
      scheduleMode: ExerciseScheduleMode;
      scheduledDates: string[];
      dailyStartDate: string;
    },
  ) => {
    if (!quickSendState) return;
    const { source } = quickSendState;
    const count = await sendRoutineToPatient(targetPatientId, {
      sourcePatientId: source.sourcePatientId,
      routineTitle: options.routineTitle,
      location: options.location,
      timeOfDay: options.timeOfDay,
      scheduleMode: options.scheduleMode,
      scheduledDates: options.scheduledDates,
      dailyStartDate: options.dailyStartDate,
      routineVideoUrl: source.routineVideoUrl,
      routineVideoId: source.routineVideoId,
      routineVideoName: source.routineVideoName,
      exercises: source.exercises,
    });
    const targetPatient = patients.find((p) => p.id === targetPatientId);
    const targetFirstName = targetPatient?.fullName.split(' ')[0] || 'el paciente';
    const momentSuffix =
      options.timeOfDay && options.timeOfDay !== 'Libre' ? ` (${options.timeOfDay})` : '';
    setFormSuccess(
      `Rutina "${options.routineTitle}"${momentSuffix} enviada a ${targetFirstName} (${count} ${count === 1 ? 'ejercicio' : 'ejercicios'}).`,
    );
    window.setTimeout(() => setFormSuccess(null), 5000);
  };

  // Schedule date management (all dates allowed, including kine session days)
  const addSpecificDate = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    setSelectedDates((prev) => Array.from(new Set([...prev, iso])).sort());
  };

  const removeSpecificDate = (iso: string) => {
    setSelectedDates((prev) => prev.filter((d) => d !== iso));
  };

  const applyDatePreset = (preset: 'today' | 'tomorrow' | 'mwf2w' | 'tts2w') => {
    if (preset === 'today') {
      addSpecificDate(todayIso);
      return;
    }
    if (preset === 'tomorrow') {
      addSpecificDate(addDaysIso(todayIso, 1));
      return;
    }
    const weekdays = preset === 'mwf2w' ? [1, 3, 5] : [2, 4, 6];
    const generated = generateWeekdayPresetDates(todayIso, weekdays, 14);
    setSelectedDates((prev) => Array.from(new Set([...prev, ...generated])).sort());
  };

  // Routine-level MP4 upload
  const handleRoutineMp4Change = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRoutineVideoError(null);
    setRoutineVideoUploading(true);
    setRoutineVideoStatus('Preparando MP4 de la rutina...');
    setRoutineVideoProgress(5);
    try {
      const res = await prepareAndUploadJumpVideo(patient.id, file, {
        onStatus: (msg) => setRoutineVideoStatus(msg),
        onProgress: (pct) => setRoutineVideoProgress(pct),
      });
      setRoutineVideoId(res.videoId);
      setRoutineVideoName(res.videoName);
      setRoutineVideoUrl('');
      setRoutineVideoMode('mp4');
    } catch (err) {
      setRoutineVideoError(
        err instanceof Error ? err.message : 'No se pudo subir el video MP4 de la rutina.',
      );
    } finally {
      setRoutineVideoUploading(false);
    }
  };

  // Per-exercise draft helpers
  const updateDraft = (localKey: string, patch: Partial<ExerciseDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.localKey === localKey ? { ...d, ...patch } : d)),
    );
  };

  const addExerciseDraft = () => {
    setDrafts((prev) => [...prev, createEmptyExerciseDraft()]);
  };

  const duplicateExerciseDraft = (index: number) => {
    setDrafts((prev) => {
      const source = prev[index];
      if (!source) return prev;
      const copy: ExerciseDraft = {
        ...source,
        localKey: makeDraftKey(),
        existingId: undefined,
        videos: source.videos.map((v) => ({
          ...v,
          localKey: makeDraftKey(),
          id: makeVideoId(),
          uploading: false,
          uploadStatus: '',
          uploadProgress: 0,
          uploadError: null,
        })),
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const moveExerciseDraft = (index: number, direction: -1 | 1) => {
    setDrafts((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeExerciseDraft = (localKey: string) => {
    setDrafts((prev) => (prev.length <= 1 ? prev : prev.filter((d) => d.localKey !== localKey)));
  };

  // Multi-video helpers per exercise
  const updateExerciseVideo = (
    exerciseKey: string,
    videoKey: string,
    patch: Partial<ExerciseVideoDraft>,
  ) => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.localKey === exerciseKey
          ? {
              ...d,
              videos: d.videos.map((v) => (v.localKey === videoKey ? { ...v, ...patch } : v)),
            }
          : d,
      ),
    );
  };

  const addExerciseUrlVideo = (exerciseKey: string) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.localKey !== exerciseKey || d.videos.length >= MAX_VIDEOS_PER_EXERCISE) {
          return d;
        }
        return {
          ...d,
          videos: [
            ...d.videos,
            {
              localKey: makeDraftKey(),
              id: makeVideoId(),
              label: '',
              mode: 'url',
              videoUrl: '',
              videoId: '',
              videoName: '',
              uploading: false,
              uploadStatus: '',
              uploadProgress: 0,
              uploadError: null,
            },
          ],
        };
      }),
    );
  };

  const moveExerciseVideo = (exerciseKey: string, videoIndex: number, direction: -1 | 1) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.localKey !== exerciseKey) return d;
        const target = videoIndex + direction;
        if (target < 0 || target >= d.videos.length) return d;
        const nextVideos = [...d.videos];
        const [item] = nextVideos.splice(videoIndex, 1);
        nextVideos.splice(target, 0, item);
        return { ...d, videos: nextVideos };
      }),
    );
  };

  const removeExerciseVideo = (exerciseKey: string, videoKey: string) => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.localKey === exerciseKey
          ? { ...d, videos: d.videos.filter((v) => v.localKey !== videoKey) }
          : d,
      ),
    );
  };

  const handleExerciseMultiMp4Upload = async (
    exerciseKey: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const selectedFiles = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    const currentDraft = drafts.find((d) => d.localKey === exerciseKey);
    const remainingSlots = Math.max(
      0,
      MAX_VIDEOS_PER_EXERCISE - (currentDraft?.videos.length ?? 0),
    );
    const filesToUpload = selectedFiles.slice(0, remainingSlots);
    if (filesToUpload.length === 0) return;

    const queuedItems: Array<{ file: File; draftItem: ExerciseVideoDraft }> = filesToUpload.map(
      (file) => ({
        file,
        draftItem: {
          localKey: makeDraftKey(),
          id: makeVideoId(),
          label: '',
          mode: 'mp4',
          videoUrl: '',
          videoId: '',
          videoName: file.name,
          uploading: true,
          uploadStatus: 'En cola...',
          uploadProgress: 5,
          uploadError: null,
        },
      }),
    );

    setDrafts((prev) =>
      prev.map((d) =>
        d.localKey === exerciseKey
          ? {
              ...d,
              videos: [...d.videos, ...queuedItems.map((q) => q.draftItem)].slice(
                0,
                MAX_VIDEOS_PER_EXERCISE,
              ),
            }
          : d,
      ),
    );

    // Upload sequentially to keep browser memory stable when transcoding multiple MP4s
    for (const { file, draftItem } of queuedItems) {
      updateExerciseVideo(exerciseKey, draftItem.localKey, {
        uploadStatus: 'Preparando MP4...',
        uploadProgress: 8,
        uploadError: null,
      });
      try {
        const res = await prepareAndUploadJumpVideo(patient.id, file, {
          onStatus: (msg) =>
            updateExerciseVideo(exerciseKey, draftItem.localKey, { uploadStatus: msg }),
          onProgress: (pct) =>
            updateExerciseVideo(exerciseKey, draftItem.localKey, { uploadProgress: pct }),
        });
        updateExerciseVideo(exerciseKey, draftItem.localKey, {
          uploading: false,
          videoId: res.videoId,
          videoName: res.videoName,
          videoUrl: '',
          uploadProgress: 100,
          uploadError: null,
        });
      } catch (err) {
        updateExerciseVideo(exerciseKey, draftItem.localKey, {
          uploading: false,
          uploadError:
            err instanceof Error ? err.message : 'No se pudo subir este video MP4.',
        });
      }
    }
  };

  const handleReplaceExerciseMp4 = async (
    exerciseKey: string,
    videoKey: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    updateExerciseVideo(exerciseKey, videoKey, {
      uploading: true,
      uploadError: null,
      uploadStatus: 'Preparando MP4...',
      uploadProgress: 5,
    });
    try {
      const res = await prepareAndUploadJumpVideo(patient.id, file, {
        onStatus: (msg) => updateExerciseVideo(exerciseKey, videoKey, { uploadStatus: msg }),
        onProgress: (pct) => updateExerciseVideo(exerciseKey, videoKey, { uploadProgress: pct }),
      });
      updateExerciseVideo(exerciseKey, videoKey, {
        uploading: false,
        mode: 'mp4',
        videoId: res.videoId,
        videoName: res.videoName,
        videoUrl: '',
        uploadProgress: 100,
        uploadError: null,
      });
    } catch (err) {
      updateExerciseVideo(exerciseKey, videoKey, {
        uploading: false,
        uploadError:
          err instanceof Error ? err.message : 'No se pudo subir el archivo MP4.',
      });
    }
  };

  const anyVideoUploading =
    routineVideoUploading || drafts.some((d) => d.videos.some((v) => v.uploading));

  // Submit full routine
  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || anyVideoUploading) return;

    const cleanRoutineTitle = routineTitle.trim() || `Rutina ${routineLocation}`;
    if (cleanRoutineTitle.length > 120) {
      setFormError('El nombre de la rutina no puede superar 120 caracteres.');
      return;
    }

    const cleanRoutineVideoUrl =
      routineVideoMode === 'url' ? routineVideoUrl.trim() : '';
    const cleanRoutineVideoId =
      routineVideoMode === 'mp4' ? routineVideoId.trim() : '';
    const cleanRoutineVideoName =
      routineVideoMode === 'mp4' ? routineVideoName.trim() : '';

    if (cleanRoutineVideoUrl && !isValidHttpsVideoUrl(cleanRoutineVideoUrl)) {
      setFormError(
        'El enlace de video de la rutina debe comenzar con https:// (YouTube, Google Drive, Vimeo, Dropbox o MP4).',
      );
      return;
    }

    const cleanDates =
      scheduleMode === 'dates'
        ? sanitizeScheduledDates(selectedDates)
        : [];
    if (scheduleMode === 'dates' && cleanDates.length === 0) {
      setFormError(
        'Agrega al menos un día para esta rutina o selecciona "Rutina diaria".',
      );
      return;
    }

    const cleanDailyStart =
      scheduleMode === 'daily'
        ? /^\d{4}-\d{2}-\d{2}$/.test(dailyStartDate)
          ? dailyStartDate
          : todayIso
        : undefined;

    const computedFrequency =
      scheduleMode === 'daily'
        ? 'Diario'
        : cleanDates.length === 1
          ? `Día ${formatShortDateEs(cleanDates[0])}`
          : `${cleanDates.length} días agendados`;

    if (drafts.length === 0) {
      setFormError('Agrega al menos un ejercicio a la rutina.');
      return;
    }

    const prepareDraftVideos = (draft: ExerciseDraft): ExerciseVideoAttachment[] => {
      const nonBlank = draft.videos.filter(
        (v) =>
          v.videoUrl.trim().length > 0 ||
          v.videoId.trim().length > 0 ||
          v.label.trim().length > 0,
      );
      return nonBlank.map((v, vIdx) => {
        const item: ExerciseVideoAttachment = {
          id: /^[a-zA-Z0-9_-]+$/.test(v.id) ? v.id : makeVideoId() + `-${vIdx + 1}`,
        };
        if (v.label.trim()) item.label = v.label.trim().slice(0, 80);
        if (v.mode === 'url' && v.videoUrl.trim()) {
          item.videoUrl = v.videoUrl.trim();
        } else if (v.mode === 'mp4' && v.videoId.trim()) {
          item.videoId = v.videoId.trim();
          if (v.videoName.trim()) item.videoName = v.videoName.trim().slice(0, 140);
        }
        return item;
      });
    };

    for (let i = 0; i < drafts.length; i += 1) {
      const d = drafts[i];
      const cleanCategory = d.category.trim() || 'Rehabilitación';
      const candidateVideos = prepareDraftVideos(d);
      const err = validateExerciseInput({
        title: d.title,
        category: cleanCategory,
        sets: Number(d.sets),
        reps: d.reps,
        restSeconds: Number(d.restSeconds),
        frequency: computedFrequency,
        tips: d.tips,
        caution: d.caution,
        videos: candidateVideos,
        routineTitle: cleanRoutineTitle,
        routineVideoUrl: cleanRoutineVideoUrl,
      });
      if (err) {
        setFormError(`Ejercicio #${i + 1}: ${err}`);
        return;
      }
    }

    setFormError(null);
    setIsSaving(true);

    try {
      const targetRoutineId =
        editingRoutineId ||
        `rut-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

      // If loaded from a template belonging to a different patient, clone any cloud MP4s cleanly
      const needsCrossPatientClone =
        Boolean(builderSourcePatientId) && builderSourcePatientId !== patient.id;
      const clonedMp4Cache = new Map<string, { videoId: string; videoName: string }>();
      const resolveMp4IfNeeded = async (
        vid: string,
        fallbackName: string,
      ): Promise<{ videoId: string; videoName: string }> => {
        if (!vid || !needsCrossPatientClone) {
          return { videoId: vid, videoName: fallbackName };
        }
        const hit = clonedMp4Cache.get(vid);
        if (hit) return hit;
        const cloned = await cloneCloudJumpVideo(
          builderSourcePatientId,
          patient.id,
          vid,
          fallbackName || 'video.mp4',
        );
        const resolved = cloned ?? { videoId: vid, videoName: fallbackName };
        clonedMp4Cache.set(vid, resolved);
        return resolved;
      };

      const resolvedRoutineMp4 = cleanRoutineVideoId
        ? await resolveMp4IfNeeded(cleanRoutineVideoId, cleanRoutineVideoName)
        : { videoId: '', videoName: '' };

      const keptExistingIds = new Set<string>();
      const templateExercises: SavedRoutineExerciseItem[] = [];

      for (let idx = 0; idx < drafts.length; idx += 1) {
        const d = drafts[idx];
        const rawVideos = prepareDraftVideos(d);
        const cleanVideos: ExerciseVideoAttachment[] = [];
        for (const v of rawVideos) {
          if (v.videoId) {
            const resolved = await resolveMp4IfNeeded(v.videoId, v.videoName ?? 'video.mp4');
            cleanVideos.push({
              ...v,
              videoId: resolved.videoId,
              videoName: resolved.videoName,
            });
          } else {
            cleanVideos.push(v);
          }
        }
        const primaryVideo = cleanVideos[0];
        const cleanExVideoUrl = primaryVideo?.videoUrl ?? '';
        const cleanExVideoId = primaryVideo?.videoId ?? '';
        const cleanExVideoName = primaryVideo?.videoName ?? '';
        const cleanCategory = d.category.trim() || 'Rehabilitación';

        const tplItem: SavedRoutineExerciseItem = {
          title: d.title.trim(),
          category: cleanCategory,
          sets: Number(d.sets),
          reps: d.reps.trim(),
          restSeconds: Number(d.restSeconds),
          tips: d.tips.trim(),
        };
        if (d.load.trim()) tplItem.load = d.load.trim();
        if (d.caution.trim()) tplItem.caution = d.caution.trim();
        if (cleanVideos.length > 0) tplItem.videos = cleanVideos;
        templateExercises.push(tplItem);

        if (d.existingId) {
          keptExistingIds.add(d.existingId);
          await onUpdateExercise(d.existingId, {
            title: d.title.trim(),
            location: routineLocation,
            category: cleanCategory,
            sets: Number(d.sets),
            reps: d.reps.trim(),
            restSeconds: Number(d.restSeconds),
            load: d.load.trim(),
            frequency: computedFrequency,
            tips: d.tips.trim(),
            caution: d.caution.trim(),
            scheduledDates: cleanDates,
            routineId: targetRoutineId,
            routineTitle: cleanRoutineTitle,
            routineOrder: idx,
            timeOfDay: routineTimeOfDay,
            scheduleMode,
            dailyStartDate: cleanDailyStart ?? '',
            routineVideoUrl: cleanRoutineVideoUrl,
            routineVideoId: resolvedRoutineMp4.videoId,
            routineVideoName: resolvedRoutineMp4.videoName,
            videoUrl: cleanExVideoUrl,
            videoId: cleanExVideoId,
            videoName: cleanExVideoName,
            videos: cleanVideos,
          });
        } else {
          await onAddExercise({
            title: d.title.trim(),
            location: routineLocation,
            category: cleanCategory,
            sets: Number(d.sets),
            reps: d.reps.trim(),
            restSeconds: Number(d.restSeconds),
            load: d.load.trim(),
            frequency: computedFrequency,
            tips: d.tips.trim(),
            caution: d.caution.trim(),
            scheduledDates: cleanDates,
            active: true,
            routineId: targetRoutineId,
            routineTitle: cleanRoutineTitle,
            routineOrder: idx,
            timeOfDay: routineTimeOfDay,
            scheduleMode,
            dailyStartDate: cleanDailyStart,
            routineVideoUrl: cleanRoutineVideoUrl || undefined,
            routineVideoId: resolvedRoutineMp4.videoId || undefined,
            routineVideoName: resolvedRoutineMp4.videoName || undefined,
            videoUrl: cleanExVideoUrl || undefined,
            videoId: cleanExVideoId || undefined,
            videoName: cleanExVideoName || undefined,
            videos: cleanVideos.length > 0 ? cleanVideos : undefined,
          });
        }
      }

      // Delete any exercises that were removed while editing the routine
      if (editingOriginalIds.length > 0 && onDeleteExercise) {
        for (const oldId of editingOriginalIds) {
          if (!keptExistingIds.has(oldId)) {
            await onDeleteExercise(oldId);
          }
        }
      }

      // Also save reusable template to kinesiologist's library if checked
      let savedInLib = false;
      if (saveToLibraryOnSubmit && templateExercises.length > 0) {
        try {
          await saveRoutineTemplate({
            sourcePatientId: patient.id,
            title: cleanRoutineTitle,
            location: routineLocation,
            timeOfDay: routineTimeOfDay,
            scheduleMode,
            routineVideoUrl: cleanRoutineVideoUrl || undefined,
            routineVideoId: resolvedRoutineMp4.videoId || undefined,
            routineVideoName: resolvedRoutineMp4.videoName || undefined,
            exercises: templateExercises,
          });
          savedInLib = true;
        } catch {
          // Do not fail the patient prescription if library save encounters a transient error
        }
      }

      const wasEdit = Boolean(editingRoutineId);
      setShowBuilder(false);
      resetBuilder();
      setFormSuccess(
        wasEdit
          ? `Rutina "${cleanRoutineTitle}" actualizada (${drafts.length} ${drafts.length === 1 ? 'ejercicio' : 'ejercicios'})${savedInLib ? ' y guardada en biblioteca' : ''}.`
          : `Rutina "${cleanRoutineTitle}" enviada a la app de ${patient.fullName.split(' ')[0]} (${drafts.length} ${drafts.length === 1 ? 'ejercicio' : 'ejercicios'})${savedInLib ? ' y guardada en tu biblioteca' : ''}.`,
      );
      window.setTimeout(() => setFormSuccess(null), 5000);
    } catch (error) {
      setFormError(
        formatClinicalSaveError(error, 'No se pudo guardar la rutina. Intenta nuevamente.'),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleRoutineActive = async (group: ExerciseRoutineGroup) => {
    setBusyRoutineKey(group.key);
    try {
      const nextActive = !group.active;
      for (const ex of group.exercises) {
        await onUpdateExercise(ex.id, { active: nextActive });
      }
    } finally {
      setBusyRoutineKey(null);
    }
  };

  const handleDeleteRoutine = async (group: ExerciseRoutineGroup) => {
    if (!onDeleteExercise) return;
    setBusyRoutineKey(group.key);
    try {
      for (const ex of group.exercises) {
        await onDeleteExercise(ex.id);
      }
      setConfirmDeleteKey(null);
    } finally {
      setBusyRoutineKey(null);
    }
  };

  const handleToggleExerciseOnDate = async (exercise: PrescribedExercise, isoDate: string) => {
    const res = toggleExerciseScheduledDate(exercise.scheduledDates, isoDate, new Set());
    if (!res.changed) return;
    await onUpdateExercise(exercise.id, { scheduledDates: res.dates });
  };

  const kineSessionCountInMonth = useMemo(() => {
    let count = 0;
    for (const cell of calendarCells) {
      if (cell.inCurrentMonth && kineDatesSet.has(cell.iso)) count += 1;
    }
    return count;
  }, [calendarCells, kineDatesSet]);

  const openDayKineAppts = openDayIso ? (kineSessionsByDate.get(openDayIso) ?? []) : [];
  const openDayScheduledExercises = openDayIso ? (exercisesByDate.get(openDayIso) ?? []) : [];
  const openDayRoutineGroups = useMemo(
    () => groupExercisesIntoRoutines(openDayScheduledExercises),
    [openDayScheduledExercises],
  );
  const openDayScheduledIds = new Set(openDayScheduledExercises.map((ex) => ex.id));
  const openDayAvailableToAdd = openDayIso
    ? activeExercises.filter(
        (ex) => ex.scheduleMode !== 'daily' && !openDayScheduledIds.has(ex.id),
      )
    : [];

  return (
    <section className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#18181B]">
            Rutinas y plan de ejercicios (Casa / Gym)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Asigna rutinas de mañana, tarde o noche, guarda tus entrenamientos y reenvíalos en segundos a cualquier día o paciente.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLibrary((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showLibrary
                ? 'bg-teal-50 border-[#0F766E] text-[#0F766E]'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Biblioteca guardada ({routineTemplates.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (showBuilder) {
                setShowBuilder(false);
                resetBuilder();
              } else {
                openNewRoutineBuilder();
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showBuilder ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showBuilder ? 'Cerrar editor' : 'Nueva rutina'}
          </button>
        </div>
      </div>

      {/* Confirmation Banner */}
      {formSuccess && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-[#15803D] flex items-center justify-between gap-3"
        >
          <span>{formSuccess}</span>
          <button
            type="button"
            onClick={() => setFormSuccess(null)}
            className="p-1 rounded hover:bg-emerald-100 text-[#15803D]"
            aria-label="Cerrar mensaje"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Collapsible Saved Routine Library Drawer */}
      {showLibrary && (
        <div className="bg-white border border-teal-200/80 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-sm font-bold text-[#18181B] flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[#0F766E]" />
                Mi biblioteca de entrenamientos guardados ({routineTemplates.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Envía cualquier entrenamiento guardado a {patient.fullName.split(' ')[0]} o a otro paciente sin volver a escribir ejercicios ni subir videos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLibrary(false)}
              aria-label="Cerrar biblioteca"
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#18181B] hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {routineTemplates.length > 0 && (
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Buscar rutina guardada por nombre, momento (Mañana/Noche) o ejercicio..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-slate-50/50 focus:bg-white"
              />
            </div>
          )}

          {routineTemplates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-5 text-center space-y-1.5">
              <BookmarkPlus className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-xs font-semibold text-[#18181B]">
                Todavía no tienes entrenamientos guardados en tu biblioteca
              </p>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                Al crear una nueva rutina se guardará automáticamente si dejas marcada la casilla, o toca <span className="font-semibold text-slate-700">"Guardar"</span> en cualquiera de las rutinas ya prescritas abajo.
              </p>
            </div>
          ) : filteredTemplates.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              No se encontraron rutinas guardadas para "{librarySearch}".
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
              {filteredTemplates.map((tpl) => {
                const videoCount =
                  (tpl.routineVideoUrl || tpl.routineVideoId ? 1 : 0) +
                  tpl.exercises.reduce((acc, ex) => acc + (ex.videos?.length ?? 0), 0);
                const isConfirming = confirmDeleteTemplateId === tpl.id;

                return (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${locationChipClasses(tpl.location)}`}
                        >
                          {tpl.location === 'Casa' ? (
                            <Home className="w-2.5 h-2.5" />
                          ) : (
                            <Dumbbell className="w-2.5 h-2.5" />
                          )}
                          {tpl.location}
                        </span>
                        <RoutineTimeOfDayBadge timeOfDay={tpl.timeOfDay} compact />
                        {videoCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[10px] font-semibold text-[#0F766E] tabular-nums">
                            <Video className="w-2.5 h-2.5" />
                            {videoCount}
                          </span>
                        )}
                      </div>

                      <h4 className="font-display text-sm font-bold text-[#18181B]">
                        {tpl.title}
                      </h4>

                      <p className="text-[11px] text-slate-600 line-clamp-2">
                        <span className="font-semibold text-slate-700 tabular-nums">
                          {tpl.exercises.length}{' '}
                          {tpl.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}:
                        </span>{' '}
                        {tpl.exercises.map((ex) => ex.title).join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70">
                      <button
                        type="button"
                        onClick={() =>
                          setQuickSendState({
                            source: buildQuickSendFromTemplate(tpl),
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-[11px] font-semibold hover:bg-[#115E59] cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        Enviar rápido
                      </button>

                      <button
                        type="button"
                        onClick={() => loadTemplateIntoBuilder(tpl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Editar antes
                      </button>

                      <div className="ml-auto">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-2 py-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                void deleteRoutineTemplate(tpl.id);
                                setConfirmDeleteTemplateId(null);
                              }}
                              className="px-1.5 py-0.5 rounded bg-[#B91C1C] text-white font-semibold cursor-pointer"
                            >
                              Eliminar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTemplateId(null)}
                              className="px-1 py-0.5 text-slate-600 cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTemplateId(tpl.id)}
                            title="Eliminar de biblioteca"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Routine Builder Form */}
      {showBuilder && (
        <form
          ref={builderRef}
          onSubmit={handleSaveRoutine}
          noValidate
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-base font-bold text-[#18181B]">
                {editingRoutineId ? 'Editar rutina' : `Nueva rutina para ${patient.fullName}`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Define si es diaria o para días puntuales, añade un video opcional de la rutina y agrega todos los ejercicios con su dosificación y video.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 tabular-nums">
              {drafts.length} {drafts.length === 1 ? 'ejercicio' : 'ejercicios'}
            </span>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-[#B91C1C]"
            >
              {formError}
            </div>
          )}

          {/* Step 1: Routine metadata */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="routine-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nombre de la rutina
                </label>
                <input
                  id="routine-title"
                  type="text"
                  value={routineTitle}
                  onChange={(e) => setRoutineTitle(e.target.value)}
                  placeholder="Ej. Rutina Casa — Movilidad y Core / Tren Inferior Gym"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="routine-location"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Dónde se realiza *
                </label>
                <select
                  id="routine-location"
                  value={routineLocation}
                  onChange={(e) => setRoutineLocation(e.target.value as ExerciseLocation)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Casa">Casa</option>
                  <option value="Gimnasio">Gimnasio</option>
                  <option value="Ambos">Ambos (Casa y Gym)</option>
                </select>
              </div>
            </div>

            {/* Momento del día: Mañana / Tarde / Noche / Cualquier hora */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Momento del día (para organizar varias rutinas en un mismo día)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ROUTINE_TIME_OF_DAY_OPTIONS.map((opt) => {
                  const selected = routineTimeOfDay === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setRoutineTimeOfDay(opt)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? opt === 'Mañana'
                            ? 'bg-amber-50 border-amber-400 text-[#B45309]'
                            : opt === 'Tarde'
                              ? 'bg-sky-50 border-sky-400 text-[#0369A1]'
                              : opt === 'Noche'
                                ? 'bg-indigo-50 border-indigo-400 text-[#3730A3]'
                                : 'bg-[#18181B] border-[#18181B] text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <RoutineTimeOfDayIcon timeOfDay={opt} className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt === 'Libre' ? 'Cualquier hora' : opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Schedule Mode: Daily vs Specific Day(s) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18181B]">
                  Frecuencia de esta rutina *
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setScheduleMode('dates')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      scheduleMode === 'dates'
                        ? 'bg-[#18181B] text-white'
                        : 'text-slate-600 hover:text-[#18181B]'
                    }`}
                  >
                    <CalendarIcon className="w-3.5 h-3.5" />
                    Día(s) específico(s)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleMode('daily')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      scheduleMode === 'daily'
                        ? 'bg-[#0F766E] text-white'
                        : 'text-slate-600 hover:text-[#18181B]'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    Rutina diaria
                  </button>
                </div>
              </div>

              {scheduleMode === 'daily' ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div>
                    <label
                      htmlFor="routine-daily-start"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Activa todos los días desde
                    </label>
                    <input
                      id="routine-daily-start"
                      type="date"
                      value={dailyStartDate}
                      onChange={(e) => setDailyStartDate(e.target.value)}
                      className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed sm:pt-4">
                    Aparecerá automáticamente todos los días en la app del paciente desde el{' '}
                    <span className="font-semibold text-[#18181B]">
                      {formatShortDateEs(dailyStartDate || todayIso)}
                    </span>
                    , incluyendo los días con sesión kinésica.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div>
                      <label
                        htmlFor="routine-date-picker"
                        className="block text-[11px] font-medium text-slate-600 mb-1"
                      >
                        Elegir fecha
                      </label>
                      <input
                        id="routine-date-picker"
                        type="date"
                        value={dateInput}
                        onChange={(e) => setDateInput(e.target.value)}
                        className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => addSpecificDate(dateInput)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar día
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
                      <button
                        type="button"
                        onClick={() => applyDatePreset('today')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        + Hoy
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDatePreset('tomorrow')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        + Mañana
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDatePreset('mwf2w')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        + Lun·Mié·Vie (2 sem)
                      </button>
                      <button
                        type="button"
                        onClick={() => applyDatePreset('tts2w')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        + Mar·Jue·Sáb (2 sem)
                      </button>
                    </div>
                  </div>

                  {selectedDates.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDates.map((iso) => {
                        const hasKine = kineDatesSet.has(iso);
                        return (
                          <span
                            key={iso}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-xs font-medium text-[#0F766E]"
                          >
                            {formatShortDateEs(iso)}
                            {hasKine && (
                              <span
                                title="También hay sesión kinésica este día"
                                className="px-1 py-0.5 rounded bg-amber-100 text-[#92400E] text-[9px] font-semibold"
                              >
                                Kine
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeSpecificDate(iso)}
                              aria-label={`Quitar ${iso}`}
                              className="text-teal-700 hover:text-red-700 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                      {selectedDates.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSelectedDates([])}
                          className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-[#B91C1C] cursor-pointer"
                        >
                          Limpiar días
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Agrega 1 o varios días en los que el paciente deberá realizar esta rutina.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Routine-level optional Video (URL or MP4) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-[#0F766E]" />
                  <span className="text-xs font-semibold text-[#18181B]">
                    Video general de la rutina (opcional)
                  </span>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setRoutineVideoMode('none');
                      setRoutineVideoError(null);
                    }}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                      routineVideoMode === 'none'
                        ? 'bg-[#18181B] text-white'
                        : 'text-slate-600 hover:text-[#18181B]'
                    }`}
                  >
                    Sin video
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoutineVideoMode('url');
                      setRoutineVideoError(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium cursor-pointer ${
                      routineVideoMode === 'url'
                        ? 'bg-[#0F766E] text-white'
                        : 'text-slate-600 hover:text-[#18181B]'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                    Enlace URL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoutineVideoMode('mp4');
                      setRoutineVideoError(null);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium cursor-pointer ${
                      routineVideoMode === 'mp4'
                        ? 'bg-[#0F766E] text-white'
                        : 'text-slate-600 hover:text-[#18181B]'
                    }`}
                  >
                    <Upload className="w-3 h-3" />
                    Subir MP4
                  </button>
                </div>
              </div>

              {routineVideoMode === 'url' && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={routineVideoUrl}
                      onChange={(e) => setRoutineVideoUrl(e.target.value)}
                      placeholder="https://youtube.com/watch?v=... o enlace de Google Drive / Vimeo / MP4"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white"
                    />
                    {routineVideoUrl.trim() && getProviderLabel(routineVideoUrl) && (
                      <span className="px-2.5 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-[11px] font-semibold text-[#0F766E] shrink-0">
                        {getProviderLabel(routineVideoUrl)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Compatible con YouTube, Shorts, Google Drive, Vimeo, Dropbox o enlace directo .mp4.
                  </p>
                </div>
              )}

              {routineVideoMode === 'mp4' && (
                <div className="space-y-2">
                  {routineVideoUploading ? (
                    <div className="rounded-lg border border-teal-200 bg-white p-3 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-[#0F766E]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{routineVideoStatus || 'Optimizando y subiendo MP4...'}</span>
                        <span className="ml-auto font-mono tabular-nums">
                          {routineVideoProgress}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-[#0F766E] rounded-full transition-all duration-200"
                          style={{ width: `${Math.max(6, routineVideoProgress)}%` }}
                        />
                      </div>
                    </div>
                  ) : routineVideoId ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D] truncate">
                        <Film className="w-4 h-4 shrink-0" />
                        MP4 listo en la nube: {routineVideoName || 'rutina.mp4'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                          Cambiar MP4
                          <input
                            type="file"
                            accept="video/mp4,.mp4"
                            onChange={(e) => void handleRoutineMp4Change(e)}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setRoutineVideoId('');
                            setRoutineVideoName('');
                            setRoutineVideoMode('none');
                          }}
                          className="px-2 py-1 rounded-md text-[11px] font-medium text-[#B91C1C] hover:bg-red-50 cursor-pointer"
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-slate-300 bg-white hover:border-[#0F766E] hover:bg-teal-50/30 text-xs font-medium text-slate-700 cursor-pointer transition-colors">
                      <Upload className="w-4 h-4 text-[#0F766E]" />
                      <span>Seleccionar archivo MP4 para la rutina (se optimiza y sincroniza al celular)</span>
                      <input
                        type="file"
                        accept="video/mp4,.mp4"
                        onChange={(e) => void handleRoutineMp4Change(e)}
                        className="hidden"
                      />
                    </label>
                  )}

                  {routineVideoError && (
                    <p className="text-xs text-[#B91C1C]">{routineVideoError}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Unlimited Exercises inside this Routine */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-sm font-bold text-[#18181B]">
                  Ejercicios dentro de la rutina
                </h4>
                <p className="text-xs text-slate-500">
                  Agrega todos los ejercicios que quieras; en cada uno puedes adjuntar uno o varios videos (enlaces o MP4).
                </p>
              </div>
              <button
                type="button"
                onClick={addExerciseDraft}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0F766E] text-[#0F766E] text-xs font-semibold hover:bg-teal-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar ejercicio
              </button>
            </div>

            <div className="space-y-4">
              {drafts.map((draft, idx) => {
                const canAddMoreVideos = draft.videos.length < MAX_VIDEOS_PER_EXERCISE;

                return (
                  <div
                    key={draft.localKey}
                    className="rounded-xl border border-slate-200 bg-slate-50/45 p-4 space-y-3.5"
                  >
                    {/* Exercise Row Header */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E] font-mono tabular-nums">
                        Ejercicio #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveExerciseDraft(idx, -1)}
                          disabled={idx === 0}
                          title="Subir"
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveExerciseDraft(idx, 1)}
                          disabled={idx === drafts.length - 1}
                          title="Bajar"
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateExerciseDraft(idx)}
                          title="Duplicar ejercicio"
                          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        {drafts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeExerciseDraft(draft.localKey)}
                            title="Quitar ejercicio"
                            className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Exercise Name & Category */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Nombre del ejercicio *
                        </label>
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { title: e.target.value })
                          }
                          placeholder="Ej. Puente de glúteo unilateral con banda"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Grupo / Categoría
                        </label>
                        <input
                          type="text"
                          value={draft.category}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { category: e.target.value })
                          }
                          placeholder="Ej. Rodilla / Glúteo"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    {/* Dosage row */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Series *
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={draft.sets}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { sets: e.target.value })
                          }
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Reps / Tiempo *
                        </label>
                        <input
                          type="text"
                          value={draft.reps}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { reps: e.target.value })
                          }
                          placeholder="12 reps o 40 seg"
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Descanso (seg) *
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={600}
                          value={draft.restSeconds}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { restSeconds: e.target.value })
                          }
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Carga / Material
                        </label>
                        <input
                          type="text"
                          value={draft.load}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { load: e.target.value })
                          }
                          placeholder="Peso corporal / Banda"
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    {/* Tips & Caution */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Indicaciones técnicas (opcional)
                        </label>
                        <input
                          type="text"
                          value={draft.tips}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { tips: e.target.value })
                          }
                          placeholder="Ej. Mantén rodilla alineada y controla la bajada en 3s"
                          className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Señal de alerta (opcional)
                        </label>
                        <input
                          type="text"
                          value={draft.caution}
                          onChange={(e) =>
                            updateDraft(draft.localKey, { caution: e.target.value })
                          }
                          placeholder="Ej. Detener si dolor supera EVA 4/10"
                          className="w-full px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    {/* Per-exercise Multi-Video Attachments */}
                    <div className="pt-2.5 border-t border-slate-200/80 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                          <Film className="w-3.5 h-3.5 text-[#0F766E]" />
                          Videos del ejercicio (opcional)
                          {draft.videos.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-[10px] font-mono font-bold text-[#0F766E] tabular-nums">
                              {draft.videos.length}/{MAX_VIDEOS_PER_EXERCISE}
                            </span>
                          )}
                        </span>

                        {canAddMoreVideos && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => addExerciseUrlVideo(draft.localKey)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-[#0F766E] hover:text-[#0F766E] text-[11px] font-semibold text-slate-700 transition-colors cursor-pointer"
                            >
                              <Link2 className="w-3 h-3" />
                              + Agregar enlace
                            </button>
                            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 text-[11px] font-semibold text-[#0F766E] transition-colors cursor-pointer">
                              <Upload className="w-3 h-3" />
                              + Subir MP4
                              <input
                                type="file"
                                accept="video/mp4,.mp4"
                                multiple
                                onChange={(e) =>
                                  void handleExerciseMultiMp4Upload(draft.localKey, e)
                                }
                                className="hidden"
                              />
                            </label>
                          </div>
                        )}
                      </div>

                      {draft.videos.length > 0 && (
                        <div className="space-y-2">
                          {draft.videos.map((vid, vIdx) => {
                            const vidProvider =
                              vid.mode === 'url' && vid.videoUrl.trim()
                                ? getProviderLabel(vid.videoUrl)
                                : null;

                            return (
                              <div
                                key={vid.localKey}
                                className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] font-mono font-bold text-[#0F766E] tabular-nums shrink-0">
                                    Video #{vIdx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={vid.label}
                                    maxLength={80}
                                    onChange={(e) =>
                                      updateExerciseVideo(draft.localKey, vid.localKey, {
                                        label: e.target.value,
                                      })
                                    }
                                    placeholder="Etiqueta opcional (ej. Vista frontal, Vista lateral, Progresión)"
                                    className="flex-1 min-w-[160px] px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-slate-50/60 focus:bg-white"
                                  />
                                  <div className="flex items-center gap-1 shrink-0 ml-auto">
                                    {draft.videos.length > 1 && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            moveExerciseVideo(draft.localKey, vIdx, -1)
                                          }
                                          disabled={vIdx === 0}
                                          title="Subir video"
                                          className="p-1 rounded border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                                        >
                                          <ArrowUp className="w-3 h-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            moveExerciseVideo(draft.localKey, vIdx, 1)
                                          }
                                          disabled={vIdx === draft.videos.length - 1}
                                          title="Bajar video"
                                          className="p-1 rounded border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-35 cursor-pointer"
                                        >
                                          <ArrowDown className="w-3 h-3" />
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        removeExerciseVideo(draft.localKey, vid.localKey)
                                      }
                                      title="Quitar este video"
                                      className="p-1 rounded border border-slate-200 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>

                                {vid.mode === 'url' ? (
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="url"
                                      value={vid.videoUrl}
                                      onChange={(e) =>
                                        updateExerciseVideo(draft.localKey, vid.localKey, {
                                          videoUrl: e.target.value,
                                        })
                                      }
                                      placeholder="https://youtube.com/... o Google Drive / Vimeo / enlace .mp4"
                                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                                    />
                                    {vidProvider && (
                                      <span className="px-2 py-1 rounded bg-teal-50 border border-teal-200 text-[10px] font-semibold text-[#0F766E] shrink-0">
                                        {vidProvider}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    {vid.uploading ? (
                                      <div className="rounded-md border border-teal-200 bg-teal-50/30 p-2 space-y-1.5">
                                        <div className="flex items-center gap-2 text-[11px] font-medium text-[#0F766E]">
                                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                          <span className="truncate">
                                            {vid.uploadStatus || 'Subiendo MP4...'}
                                          </span>
                                          <span className="ml-auto font-mono tabular-nums shrink-0">
                                            {vid.uploadProgress}%
                                          </span>
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                          <div
                                            className="h-full bg-[#0F766E] rounded-full transition-all duration-200"
                                            style={{
                                              width: `${Math.max(6, vid.uploadProgress)}%`,
                                            }}
                                          />
                                        </div>
                                      </div>
                                    ) : vid.videoId ? (
                                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5 text-xs">
                                        <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D] truncate">
                                          <Film className="w-3.5 h-3.5 shrink-0" />
                                          {vid.videoName || 'ejercicio.mp4'} (en la nube)
                                        </span>
                                        <label className="px-2 py-0.5 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                                          Cambiar MP4
                                          <input
                                            type="file"
                                            accept="video/mp4,.mp4"
                                            onChange={(e) =>
                                              void handleReplaceExerciseMp4(
                                                draft.localKey,
                                                vid.localKey,
                                                e,
                                              )
                                            }
                                            className="hidden"
                                          />
                                        </label>
                                      </div>
                                    ) : (
                                      <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-md border border-dashed border-slate-300 bg-slate-50/50 hover:border-[#0F766E] text-xs font-medium text-slate-700 cursor-pointer">
                                        <Upload className="w-3.5 h-3.5 text-[#0F766E]" />
                                        <span>Seleccionar archivo MP4</span>
                                        <input
                                          type="file"
                                          accept="video/mp4,.mp4"
                                          onChange={(e) =>
                                            void handleReplaceExerciseMp4(
                                              draft.localKey,
                                              vid.localKey,
                                              e,
                                            )
                                          }
                                          className="hidden"
                                        />
                                      </label>
                                    )}
                                    {vid.uploadError && (
                                      <p className="text-[11px] text-[#B91C1C]">
                                        {vid.uploadError}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addExerciseDraft}
              className="w-full py-2.5 rounded-xl border border-dashed border-teal-300 bg-teal-50/40 hover:bg-teal-50 text-xs font-semibold text-[#0F766E] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar otro ejercicio a esta rutina
            </button>
          </div>

          {/* Builder Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={saveToLibraryOnSubmit}
                onChange={(e) => setSaveToLibraryOnSubmit(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
              />
              <span>Guardar también en mi biblioteca para reenviar fácilmente</span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowBuilder(false);
                  resetBuilder();
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving || anyVideoUploading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] disabled:opacity-50 cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <BrandLogo variant="dark" size="btn" showWordmark={false} />
                )}
                {anyVideoUploading
                  ? 'Esperando carga de video...'
                  : isSaving
                    ? 'Guardando rutina...'
                    : editingRoutineId
                      ? 'Guardar cambios de la rutina'
                      : 'Guardar rutina y enviar a app paciente'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Prescribed Routines Overview List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Rutinas prescritas ({allRoutineGroups.length})
          </h3>
        </div>

        {allRoutineGroups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-2">
            <Dumbbell className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-[#18181B]">
              Aún no hay rutinas prescritas para {patient.fullName.split(' ')[0]}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Crea una rutina diaria o para días específicos con ejercicios ilimitados y videos demostrativos.
            </p>
            <button
              type="button"
              onClick={() => openNewRoutineBuilder()}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Crear primera rutina
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {allRoutineGroups.map((group) => {
              const isExpanded = Boolean(expandedRoutineKeys[group.key]);
              const isBusy = busyRoutineKey === group.key;
              const isConfirmingDelete = confirmDeleteKey === group.key;

              return (
                <div
                  key={group.key}
                  className={`rounded-xl border bg-white overflow-hidden transition-colors ${
                    group.active ? 'border-slate-200' : 'border-slate-200/70 opacity-75'
                  }`}
                >
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${locationChipClasses(group.location)}`}
                        >
                          {group.location === 'Casa' ? (
                            <Home className="w-3 h-3" />
                          ) : (
                            <Dumbbell className="w-3 h-3" />
                          )}
                          {group.location}
                        </span>

                        <RoutineTimeOfDayBadge timeOfDay={group.timeOfDay} />

                        {group.scheduleMode === 'daily' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-[#15803D]">
                            <Repeat className="w-3 h-3" />
                            Diaria
                            {group.dailyStartDate
                              ? ` · desde ${formatShortDateEs(group.dailyStartDate)}`
                              : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700 tabular-nums">
                            <CalendarIcon className="w-3 h-3" />
                            {group.scheduledDates.length}{' '}
                            {group.scheduledDates.length === 1 ? 'día agendado' : 'días agendados'}
                          </span>
                        )}

                        {group.hasAnyVideo && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-semibold text-[#0F766E]">
                            <Video className="w-3 h-3" />
                            Con video
                          </span>
                        )}

                        {!group.active && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-[#B45309]">
                            Pausada
                          </span>
                        )}
                      </div>

                      <h4 className="font-display text-sm font-bold text-[#18181B]">
                        {group.routineTitle}
                      </h4>

                      <p className="text-xs text-slate-500">
                        <span className="font-semibold text-slate-700 tabular-nums">
                          {group.exercises.length}{' '}
                          {group.exercises.length === 1 ? 'ejercicio' : 'ejercicios'}:
                        </span>{' '}
                        {group.exercises.map((ex) => ex.title).join(' · ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setQuickSendState({
                            source: buildQuickSendFromGroup(group),
                          })
                        }
                        title="Reenviar esta rutina a otros días, momento del día o a otro paciente"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Reenviar
                      </button>

                      <button
                        type="button"
                        disabled={savingLibraryKey === group.key}
                        onClick={() => void handleSaveGroupToLibrary(group)}
                        title="Guardar esta rutina en tu biblioteca reutilizable"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                          savedLibraryKeys[group.key]
                            ? 'bg-emerald-50 border-emerald-200 text-[#15803D]'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {savingLibraryKey === group.key ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : savedLibraryKeys[group.key] ? (
                          <BookmarkCheck className="w-3.5 h-3.5" />
                        ) : (
                          <BookmarkPlus className="w-3.5 h-3.5" />
                        )}
                        {savedLibraryKeys[group.key] ? 'Guardada' : 'Guardar'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRoutineKeys((prev) => ({
                            ...prev,
                            [group.key]: !prev[group.key],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            Ocultar
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            Ver detalle
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditRoutineBuilder(group)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Editar
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleRoutineActive(group)}
                        title={group.active ? 'Pausar rutina' : 'Activar rutina'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        {group.active ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            Pausar
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-[#0F766E]" />
                            Activar
                          </>
                        )}
                      </button>

                      {onDeleteExercise &&
                        (isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-2 py-1 text-[11px]">
                            <span className="font-semibold text-[#B91C1C]">¿Eliminar?</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteRoutine(group)}
                              className="px-2 py-0.5 rounded bg-[#B91C1C] text-white font-semibold hover:bg-red-800 cursor-pointer"
                            >
                              Sí
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="px-1.5 py-0.5 rounded text-slate-600 hover:bg-white cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(group.key)}
                            title="Eliminar rutina"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-3 border-t border-slate-100 bg-slate-50/40 space-y-3">
                      {group.scheduleMode === 'dates' && group.scheduledDates.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                          <span className="font-semibold">Días agendados:</span>
                          {group.scheduledDates.slice(0, 12).map((iso) => (
                            <span
                              key={iso}
                              className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono tabular-nums"
                            >
                              {formatShortDateEs(iso)}
                            </span>
                          ))}
                          {group.scheduledDates.length > 12 && (
                            <span className="text-slate-500">
                              +{group.scheduledDates.length - 12} más
                            </span>
                          )}
                        </div>
                      )}

                      {(group.routineVideoUrl || group.routineVideoId) && (
                        <ExerciseVideoPlayer
                          patientId={patient.id}
                          videoUrl={group.routineVideoUrl}
                          videoId={group.routineVideoId}
                          videoName={group.routineVideoName}
                          label="Ver video general de la rutina"
                        />
                      )}

                      <div className="space-y-2.5">
                        {group.exercises.map((ex, idx) => (
                          <div
                            key={ex.id}
                            className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-xs font-bold text-[#0F766E] tabular-nums">
                                  {String(idx + 1).padStart(2, '0')}.
                                </span>
                                <h5 className="text-xs sm:text-sm font-semibold text-[#18181B]">
                                  {ex.title}
                                </h5>
                              </div>
                              <span className="text-xs font-semibold text-[#0F766E] font-mono tabular-nums">
                                {ex.sets} × {ex.reps}
                                {ex.restSeconds > 0 ? ` · ${ex.restSeconds}s` : ''}
                                {ex.load ? ` · ${ex.load}` : ''}
                              </span>
                            </div>

                            {ex.tips && (
                              <p className="text-xs text-slate-600 leading-relaxed">{ex.tips}</p>
                            )}

                            {ex.caution && (
                              <p className="text-xs text-[#B45309] flex items-start gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{ex.caution}</span>
                              </p>
                            )}

                            {getExerciseVideos(ex).length > 0 && (
                              <div className="pt-1">
                                <ExerciseVideoList
                                  patientId={patient.id}
                                  videos={getExerciseVideos(ex)}
                                  singleLabel="Ver video del ejercicio"
                                  compact
                                />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-Width Monthly Exercise Calendar (Blocks Kinesiology Session Days) */}
      <div
        id="exercise-calendar"
        className="bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        {/* Calendar Top Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mes anterior del calendario de ejercicios"
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#18181B] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 border-x border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Mes siguiente del calendario de ejercicios"
                className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-[#18181B] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <h3 className="font-display text-base font-bold text-[#18181B] tracking-tight">
              {formatMonthYearEs(viewYear, viewMonth)}
            </h3>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
            <Stethoscope className="w-3.5 h-3.5 text-[#B45309]" />
            {kineSessionCountInMonth}{' '}
            {kineSessionCountInMonth === 1 ? 'día con sesión kinésica' : 'días con sesión kinésica'}
          </span>
        </div>

        {/* Weekday Header */}
        <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
          {WEEKDAY_HEADERS.map((day) => (
            <div
              key={day}
              className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Monthly Day Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {calendarCells.map((cell) => {
            const kineAppts = kineSessionsByDate.get(cell.iso) ?? [];
            const hasKine = kineAppts.length > 0;
            const isToday = cell.iso === todayIso;
            const isOpened = cell.iso === openDayIso;
            const dayExs = exercisesByDate.get(cell.iso) ?? [];
            const dayGroups = dayExs.length > 0 ? groupExercisesIntoRoutines(dayExs) : [];
            const maxVisibleGroups = hasKine ? 1 : 2;

            return (
              <button
                key={cell.iso}
                type="button"
                data-date={cell.iso}
                aria-label={`${formatFullDateEs(cell.iso)}, ${
                  hasKine && dayExs.length > 0
                    ? `sesión kinésica a las ${kineAppts[0].time} y ${dayExs.length} ejercicios agendados`
                    : hasKine
                      ? `sesión kinésica a las ${kineAppts[0].time}`
                      : dayExs.length === 0
                        ? 'sin nada agendado'
                        : `${dayExs.length} ejercicios agendados`
                }`}
                onClick={() => setOpenDayIso(cell.iso)}
                className={`min-h-[96px] p-2.5 text-left flex flex-col justify-between transition-colors relative focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0F766E]/40 cursor-pointer ${
                  hasKine
                    ? 'bg-amber-50/45 hover:bg-amber-50/75'
                    : cell.inCurrentMonth
                      ? 'bg-white hover:bg-slate-50/90'
                      : 'bg-slate-50/40 text-slate-400 hover:bg-slate-50'
                } ${
                  isOpened
                    ? hasKine
                      ? 'ring-2 ring-inset ring-amber-400'
                      : 'ring-2 ring-inset ring-[#0F766E]'
                    : ''
                }`}
              >
                {/* Day number + status indicator */}
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-semibold tabular-nums ${
                      isToday
                        ? 'bg-[#18181B] text-white'
                        : hasKine
                          ? 'text-[#92400E]'
                          : cell.inCurrentMonth
                            ? 'text-[#18181B]'
                            : 'text-slate-400'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {dayExs.length > 0 ? (
                    <span className="text-[10px] font-semibold text-[#0F766E] tabular-nums">
                      {dayExs.length} ej.
                    </span>
                  ) : hasKine ? (
                    <span
                      title={`Sesión kinésica (${kineAppts[0].time})`}
                      className="inline-flex items-center justify-center w-5 h-5 rounded bg-amber-100 text-[#B45309]"
                    >
                      <Stethoscope className="w-3 h-3" />
                    </span>
                  ) : null}
                </div>

                {/* Cell Content: Kine Session (if any) + Routines/Exercises */}
                <div className="mt-1.5 space-y-1 w-full">
                  {hasKine && (
                    <div className="px-1.5 py-0.5 rounded-md bg-amber-100/80 border border-amber-200/90 text-[10px] font-medium text-[#92400E] leading-tight truncate">
                      <span className="font-semibold">Kine</span>{' '}
                      <span className="tabular-nums opacity-90">{kineAppts[0].time}</span>
                    </div>
                  )}
                  {dayGroups.slice(0, maxVisibleGroups).map((grp) => (
                    <div
                      key={grp.key}
                      className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium truncate flex items-center gap-1 ${locationChipClasses(grp.location)}`}
                      title={`${grp.timeOfDay && grp.timeOfDay !== 'Libre' ? `[${grp.timeOfDay}] ` : ''}${grp.routineTitle} (${grp.exercises.length} ej.)`}
                    >
                      {grp.timeOfDay && grp.timeOfDay !== 'Libre' && (
                        <RoutineTimeOfDayIcon
                          timeOfDay={grp.timeOfDay}
                          className="w-2.5 h-2.5 shrink-0 opacity-85"
                        />
                      )}
                      {grp.scheduleMode === 'daily' && (
                        <Repeat className="w-2.5 h-2.5 shrink-0 opacity-80" />
                      )}
                      <span className="truncate">{grp.routineTitle}</span>
                    </div>
                  ))}
                  {dayGroups.length > maxVisibleGroups && (
                    <p className="text-[10px] font-medium text-slate-500 pl-1 tabular-nums">
                      +{dayGroups.length - maxVisibleGroups} más
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Calendar Legend */}
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-100 border border-teal-300" />
            Casa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-300" />
            Gimnasio
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-100 border border-sky-300" />
            Ambos
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#0F766E]">
            <Repeat className="w-3 h-3" />
            Rutina diaria
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#92400E] font-medium">
            <Stethoscope className="w-3 h-3 text-[#B45309]" />
            Sesión kinésica (compatible con rutinas)
          </span>
        </div>
      </div>

      {/* Detailed Day Modal */}
      {openDayIso && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="day-detail-title"
          onClick={() => setOpenDayIso(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {openDayIso === todayIso ? 'Hoy · Detalle del día' : 'Detalle del día'}
                </p>
                <h3
                  id="day-detail-title"
                  className="font-display text-lg font-bold text-[#18181B] mt-0.5"
                >
                  {formatFullDateEs(openDayIso)}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {openDayKineAppts.length > 0 && openDayScheduledExercises.length > 0
                    ? `Sesión kinésica + ${openDayScheduledExercises.length} ${
                        openDayScheduledExercises.length === 1
                          ? 'ejercicio agendado'
                          : 'ejercicios agendados'
                      }`
                    : openDayKineAppts.length > 0
                      ? 'Sesión kinésica agendada · sin ejercicios extra todavía'
                      : openDayScheduledExercises.length === 0
                        ? 'Sin nada agendado'
                        : `${openDayScheduledExercises.length} ${
                            openDayScheduledExercises.length === 1
                              ? 'ejercicio agendado'
                              : 'ejercicios agendados'
                          } para ${patient.fullName.split(' ')[0]}`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openNewRoutineBuilder(openDayIso)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nueva rutina aquí
                </button>
                <button
                  type="button"
                  onClick={() => setOpenDayIso(null)}
                  aria-label="Cerrar detalle del día"
                  className="p-2 rounded-lg text-slate-400 hover:text-[#18181B] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {openDayKineAppts.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/75 p-4 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                      <Stethoscope className="w-4 h-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[#92400E]">
                        Sesión kinésica agendada este día
                      </p>
                      <p className="text-[11px] text-amber-900/80">
                        Puedes combinar la sesión con rutinas diarias o tareas específicas para casa/gimnasio.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {openDayKineAppts.map((appt) => (
                      <div
                        key={appt.id}
                        className="bg-white border border-amber-200/80 rounded-lg p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#18181B] inline-flex items-center gap-1.5 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#0F766E]" />
                            {appt.time} · {appt.durationMinutes} min
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-[#92400E] text-[11px] font-semibold">
                            {appt.status}
                          </span>
                        </div>
                        <p className="text-slate-700 font-medium">
                          {appt.sessionType} ·{' '}
                          {appt.modality === 'Consulta'
                            ? 'En consulta'
                            : appt.modality === 'Domicilio'
                              ? 'A domicilio'
                              : 'Online'}
                        </p>
                        {appt.notes && (
                          <p className="text-slate-600 leading-relaxed">{appt.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Scheduled Routines & Exercises */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Rutinas y ejercicios para el {formatShortDateEs(openDayIso)}
                </h4>

                    {openDayRoutineGroups.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-2">
                        <CalendarIcon className="w-6 h-6 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-[#18181B]">
                          Sin nada agendado
                        </p>
                        <p className="text-xs text-slate-500">
                          No hay ejercicios de casa ni gimnasio programados para el{' '}
                          {formatShortDateEs(openDayIso)}.
                        </p>
                        <button
                          type="button"
                          onClick={() => openNewRoutineBuilder(openDayIso)}
                          className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-[#115E59] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Crear rutina para este día
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {openDayRoutineGroups.map((group) => (
                          <div
                            key={group.key}
                            className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                          >
                            {/* Routine Group Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${locationChipClasses(group.location)}`}
                                >
                                  {group.location === 'Casa' ? (
                                    <Home className="w-3 h-3" />
                                  ) : (
                                    <Dumbbell className="w-3 h-3" />
                                  )}
                                  {group.location}
                                </span>
                                <RoutineTimeOfDayBadge timeOfDay={group.timeOfDay} />
                                {group.scheduleMode === 'daily' && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-[#15803D]">
                                    <Repeat className="w-3 h-3" />
                                    Diaria
                                  </span>
                                )}
                                <h5 className="font-display text-sm font-bold text-[#18181B]">
                                  {group.routineTitle}
                                </h5>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenDayIso(null);
                                    setQuickSendState({
                                      source: buildQuickSendFromGroup(group),
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F766E] text-white text-[11px] font-semibold hover:bg-[#115E59] cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  Reenviar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditRoutineBuilder(group)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  Editar
                                </button>
                              </div>
                            </div>

                            {(group.routineVideoUrl || group.routineVideoId) && (
                              <ExerciseVideoPlayer
                                patientId={patient.id}
                                videoUrl={group.routineVideoUrl}
                                videoId={group.routineVideoId}
                                videoName={group.routineVideoName}
                                label="Ver video de la rutina"
                              />
                            )}

                            <div className="space-y-2.5">
                              {group.exercises.map((ex, idx) => (
                                <article
                                  key={ex.id}
                                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                                >
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="space-y-0.5">
                                      <h6 className="font-display text-sm font-semibold text-[#18181B]">
                                        <span className="font-mono text-xs text-[#0F766E] mr-1.5">
                                          {String(idx + 1).padStart(2, '0')}.
                                        </span>
                                        {ex.title}
                                      </h6>
                                      <p className="text-xs font-semibold text-[#0F766E] tabular-nums">
                                        {ex.sets} series × {ex.reps}
                                        {ex.restSeconds > 0 ? ` · Descanso ${ex.restSeconds}s` : ''}
                                        {ex.load ? ` · ${ex.load}` : ''}
                                      </p>
                                    </div>

                                    {ex.scheduleMode !== 'daily' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleToggleExerciseOnDate(ex, openDayIso)}
                                        className="px-2.5 py-1 rounded-md border border-slate-200 text-xs font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] transition-colors shrink-0 cursor-pointer"
                                      >
                                        Quitar día
                                      </button>
                                    )}
                                  </div>

                                  {ex.tips && (
                                    <p className="text-xs text-slate-600 leading-relaxed">
                                      {ex.tips}
                                    </p>
                                  )}

                                  {ex.caution && (
                                    <p className="text-xs text-[#B45309] flex items-start gap-1.5 pt-1 border-t border-slate-100">
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      <span>{ex.caution}</span>
                                    </p>
                                  )}

                                  {getExerciseVideos(ex).length > 0 && (
                                    <div className="pt-1">
                                      <ExerciseVideoList
                                        patientId={patient.id}
                                        videos={getExerciseVideos(ex)}
                                        singleLabel="Ver video del ejercicio"
                                        compact
                                      />
                                    </div>
                                  )}
                                </article>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick-Add Existing Non-Daily Exercises to This Day */}
                  {openDayAvailableToAdd.length > 0 && (
                    <div className="space-y-2.5 pt-4 border-t border-slate-100">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Agendar ejercicio existente para el {formatShortDateEs(openDayIso)}
                      </h4>
                      <ul className="space-y-2">
                        {openDayAvailableToAdd.map((ex) => (
                          <li
                            key={ex.id}
                            className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#18181B] truncate">
                                {ex.title}
                              </p>
                              <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                                {ex.location}
                                {ex.routineTitle ? ` · ${ex.routineTitle}` : ''} · {ex.sets} ×{' '}
                                {ex.reps}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleToggleExerciseOnDate(ex, openDayIso)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59] transition-colors shrink-0 cursor-pointer"
                            >
                              <BrandLogo variant="dark" size="btn" showWordmark={false} />
                              Agendar
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              {/* Quick-Send from Saved Routine Library directly onto this day */}
              {routineTemplates.length > 0 && openDayIso && (
                <div className="space-y-2.5 pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-[#0F766E]" />
                    Enviar rutina guardada para el {formatShortDateEs(openDayIso)}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {routineTemplates.slice(0, 6).map((tpl) => (
                      <div
                        key={tpl.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-semibold text-[#18181B] truncate">
                              {tpl.title}
                            </p>
                            <RoutineTimeOfDayBadge timeOfDay={tpl.timeOfDay} compact />
                          </div>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {tpl.location} · {tpl.exercises.length}{' '}
                            {tpl.exercises.length === 1 ? 'ej.' : 'ejs.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const targetIso = openDayIso;
                            setOpenDayIso(null);
                            setQuickSendState({
                              source: buildQuickSendFromTemplate(tpl),
                              initialDate: targetIso,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-[11px] font-semibold hover:bg-[#115E59] shrink-0 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          Enviar
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/50 flex justify-end">
              <button
                type="button"
                onClick={() => setOpenDayIso(null)}
                className="px-4 py-2 rounded-lg bg-[#18181B] text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick-Send Modal (Reenviar rutina existente o guardada) */}
      {quickSendState && (
        <QuickSendRoutineModal
          source={quickSendState.source}
          currentPatient={patient}
          patients={patients}
          initialDate={quickSendState.initialDate}
          onClose={() => setQuickSendState(null)}
          onSend={handleQuickSendSubmit}
        />
      )}
    </section>
  );
}
