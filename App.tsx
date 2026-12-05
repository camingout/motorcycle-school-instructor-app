import React, { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator, Alert, AppState, Linking, Modal, PanResponder, Platform, Pressable, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, View, useColorScheme
} from 'react-native';
import * as SecureStore from 'expo-secure-store';

type Lesson = {
  id: string; date: string; time: string; duration: number; student: string;
  school: string; color: string; type: string; price: string; rent: string; comment: string; studentPhone?: string;
};

type Student = { id: string; name: string; phone: string };
const STUDENTS_KEY = 'moto-instructor-students-v1';
const normalizeStudentName = (name: string) => name.trim().replace(/\\s+/g, ' ').toLocaleLowerCase('uk-UA');

const HOUR_START = 7;
const HOUR_END = 22;
const HOUR_HEIGHT = 72;
const COLORS = ['#2563EB', '#0F9D78', '#D97706', '#8B5CF6', '#DB2777'];
const STORAGE_KEY = 'moto-instructor-lessons-v1';
const THEME_KEY = 'moto-instructor-theme-v1';
const GOOGLE_SESSION_KEY = 'moto-instructor-google-session-v1';
const API_BASE_URL = 'https://motorcycle-school-instructor-app.vercel.app';

const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const prettyDate = (d: Date) => d.toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const minutesOf = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const money = (value: string) => Number(value || 0).toLocaleString('uk-UA');

type GoogleCalendar = { id: string; summary: string; primary?: boolean; writable: boolean; timeZone?: string };
type SyncQueueItem = { lessonId: string; operation: 'upsert' | 'delete'; lesson?: Lesson; eventId?: string };
const SYNC_QUEUE_KEY = 'moto-instructor-google-sync-queue-v1';
const EVENT_IDS_KEY = 'moto-instructor-google-event-ids-v1';
function localDateTimeIso(date: string, time: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).toISOString();
}

type LessonCardProps = {
  lesson: Lesson; top: number; height: number; textColor: string; mutedColor: string;
  onOpen: () => void; onMove: (newTime: string) => void;
};

function DraggableLessonCard({ lesson, top, height, textColor, mutedColor, onOpen, onMove }: LessonCardProps) {
  const [dragY, setDragY] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const dragReady = useRef(false);
  const pan = useMemo(() => PanResponder.create({
    // Normal taps belong to the inner Pressable; normal movement belongs to ScrollView.
    // Once Pressable reports a long press, capture the next movement for dragging.
    onStartShouldSetPanResponder: () => false,
    onStartShouldSetPanResponderCapture: () => false,
    onMoveShouldSetPanResponder: () => dragReady.current,
    onMoveShouldSetPanResponderCapture: () => dragReady.current,
    onPanResponderMove: (_event, gesture) => {
      if (dragReady.current) setDragY(gesture.dy);
    },
    onPanResponderRelease: (_event, gesture) => {
      const wasDragging = dragReady.current;
      dragReady.current = false;
      setDragActive(false);
      setDragY(0);
      if (!wasDragging) return;
      const delta = Math.round((gesture.dy / HOUR_HEIGHT * 60) / 15) * 15;
      if (delta !== 0) {
        const next = minutesOf(lesson.time) + delta;
        if (next >= HOUR_START * 60 && next < HOUR_END * 60) {
          onMove(`${pad(Math.floor(next / 60))}:${pad(next % 60)}`);
        }
      }
    },
    onPanResponderTerminate: () => {
      dragReady.current = false;
      setDragActive(false);
      setDragY(0);
    },
  }), [lesson.time, onMove]);
  return <View
    {...pan.panHandlers}
    style={[styles.lessonCard,{top:top+dragY,left:82,height,borderLeftColor:lesson.color,backgroundColor:lesson.color+'14',opacity:dragActive?0.82:1,elevation:dragActive?8:1,zIndex:dragActive?5:1}]}
  >
    <Pressable
      style={{flex:1}}
      onPress={onOpen}
      onLongPress={() => {
        dragReady.current = true;
        setDragActive(true);
      }}
      delayLongPress={650}
      pressRetentionOffset={8}
    >
      <View style={styles.lessonTop}><Text style={[styles.lessonTime,{color:lesson.color}]}>{lesson.time} · {lesson.duration} хв</Text><Text style={[styles.lessonSchool,{color:mutedColor}]}>{lesson.school}</Text></View>
      <Text style={[styles.lessonStudent,{color:textColor}]}>{lesson.student}</Text>
      {height>60 ? <Text style={[styles.lessonType,{color:mutedColor}]}>{lesson.type}</Text> : null}
      {height>84 && lesson.comment ? <Text style={[styles.lessonComment,{color:mutedColor}]} numberOfLines={1}>{lesson.comment}</Text> : null}
      {dragActive ? <Text style={[styles.lessonType,{color:lesson.color,fontWeight:'800'}]}>Переміщення · крок 15 хв</Text> : null}
    </Pressable>
  </View>;
}

export default function App() {
  const systemColorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<'system' | 'light' | 'dark'>('system');
  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemColorScheme === 'dark');
  const palette = isDark ? { page:'#101820', panel:'#18232E', border:'#2B3947', text:'#E7EEF5', muted:'#9AA9B8', subtle:'#738395', input:'#121D27', line:'#2B3947', slot:'#202D39', button:'#263442' } : { page:'#F4F6FA', panel:'#FFFFFF', border:'#E7EBF1', text:'#172438', muted:'#8A96A6', subtle:'#929EAD', input:'#FBFCFD', line:'#EDF0F4', slot:'#F5F6F8', button:'#F1F4F8' };
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [studentsReady, setStudentsReady] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [syncQueueReady, setSyncQueueReady] = useState(false);
  const [googleEventIds, setGoogleEventIds] = useState<Record<string, string>>({});
  const [syncTrigger, setSyncTrigger] = useState(0);
  const syncRunning = useRef(false);
  const [googleState, setGoogleState] = useState<'checking' | 'disconnected' | 'connected' | 'error'>('checking');
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMessage, setGoogleMessage] = useState('');
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendar[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState('');
  const [selectedCalendarSummary, setSelectedCalendarSummary] = useState('');
  const [calendarModalVisible, setCalendarModalVisible] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarReloadKey, setCalendarReloadKey] = useState(0);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [timeSuggestions, setTimeSuggestions] = useState<string[]>([]);
  const [timeConflictDetected, setTimeConflictDetected] = useState(false);
  const [form, setForm] = useState({ time: '09:00', duration: '60', student: '', studentPhone: '', school: '', type: 'Практичне заняття', price: '', rent: '', comment: '' });

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_KEY).then(saved => {
      if (active && (saved === 'light' || saved === 'dark' || saved === 'system')) setThemeMode(saved);
    }).catch(() => {});
    AsyncStorage.getItem(STORAGE_KEY).then(saved => {
      if (active && saved) setLessons(JSON.parse(saved));
    }).catch(() => {}).finally(() => { if (active) setStorageReady(true); });
    AsyncStorage.getItem(STUDENTS_KEY).then(async saved => {
      if (!active) return;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setStudents(parsed.filter(item => item && typeof item.name === 'string').map(item => ({ id: String(item.id || normalizeStudentName(item.name)), name: item.name, phone: typeof item.phone === 'string' ? item.phone : '' })));
      } else {
        const storedLessons = await AsyncStorage.getItem(STORAGE_KEY);
        if (!active || !storedLessons) return;
        const parsedLessons: Lesson[] = JSON.parse(storedLessons);
        const migrated = new Map<string, Student>();
        parsedLessons.forEach(lesson => {
          const name = typeof lesson.student === 'string' ? lesson.student.trim().replace(/\\s+/g, ' ') : '';
          const id = normalizeStudentName(name);
          if (id && !migrated.has(id)) migrated.set(id, { id, name, phone: typeof lesson.studentPhone === 'string' ? lesson.studentPhone : '' });
          else if (id && lesson.studentPhone && !migrated.get(id)?.phone) migrated.get(id)!.phone = lesson.studentPhone;
        });
        setStudents(Array.from(migrated.values()));
      }
    }).catch(() => {}).finally(() => { if (active) setStudentsReady(true); });
    Promise.all([AsyncStorage.getItem(SYNC_QUEUE_KEY), AsyncStorage.getItem(EVENT_IDS_KEY)])
      .then(([queue, ids]) => {
        if (!active) return;
        if (queue) {
          const parsed = JSON.parse(queue);
          if (Array.isArray(parsed)) setSyncQueue(parsed);
        }
        if (ids) {
          const parsed = JSON.parse(ids);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) setGoogleEventIds(parsed);
        }
      }).catch(() => {}).finally(() => { if (active) setSyncQueueReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(THEME_KEY, themeMode).catch(() => {});
  }, [themeMode]);

  useEffect(() => {
    if (storageReady) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(lessons)).catch(() => {});
  }, [lessons, storageReady]);

  useEffect(() => {
    if (studentsReady) AsyncStorage.setItem(STUDENTS_KEY, JSON.stringify(students)).catch(() => {});
  }, [students, studentsReady]);

  useEffect(() => {
    if (syncQueueReady) AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(syncQueue)).catch(() => {});
  }, [syncQueue, syncQueueReady]);

  useEffect(() => {
    if (syncQueueReady) AsyncStorage.setItem(EVENT_IDS_KEY, JSON.stringify(googleEventIds)).catch(() => {});
  }, [googleEventIds, syncQueueReady]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setSyncTrigger(value => value + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || !syncQueue.length || googleState !== 'connected' || !selectedCalendarId) return;
    const retry = setInterval(() => setSyncTrigger(value => value + 1), 30000);
    return () => clearInterval(retry);
  }, [syncQueue.length, googleState, selectedCalendarId]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    const refreshStatus = async (sessionToken: string) => {
      const response = await fetch(`${API_BASE_URL}/api/google/status`, {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (response.status === 401) {
        await SecureStore.deleteItemAsync(GOOGLE_SESSION_KEY);
        if (active) { setGoogleState('disconnected'); setGoogleEmail(''); }
        return;
      }
      if (!response.ok) throw new Error('google_status_unavailable');
      const data = await response.json();
      if (!active) return;
      if (data.connected) {
        setGoogleState('connected');
        setGoogleEmail(typeof data.email === 'string' ? data.email : '');
      } else {
        await SecureStore.deleteItemAsync(GOOGLE_SESSION_KEY);
        setGoogleState('disconnected');
        setGoogleEmail('');
      }
    };
    const finishAuthorization = async (url: string) => {
      try {
        const callback = new URL(url);
        if (callback.protocol !== 'motoinstructor:' || callback.hostname !== 'google-auth') return;
        const ticket = callback.searchParams.get('ticket') || '';
        if (!ticket) throw new Error('missing_oauth_ticket');
        setGoogleBusy(true);
        setGoogleMessage('Завершуємо підключення…');
        const response = await fetch(`${API_BASE_URL}/api/google/oauth/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticket }),
        });
        const data = await response.json();
        if (!response.ok || typeof data.session_token !== 'string') {
          throw new Error(typeof data.error === 'string' ? data.error : 'session_exchange_failed');
        }
        await SecureStore.setItemAsync(GOOGLE_SESSION_KEY, data.session_token);
        if (!active) return;
        await refreshStatus(data.session_token);
        setGoogleMessage('Google Calendar успішно підключено');
      } catch (error) {
        if (active) {
          setGoogleState('error');
          setGoogleMessage(error instanceof Error ? error.message : 'Не вдалося завершити підключення');
        }
      } finally {
        if (active) setGoogleBusy(false);
      }
    };
    SecureStore.getItemAsync(GOOGLE_SESSION_KEY).then(async token => {
      if (!active) return;
      if (!token) { setGoogleState('disconnected'); return; }
      try { await refreshStatus(token); }
      catch {
        if (active) {
          setGoogleState('error');
          setGoogleMessage('Не вдалося перевірити підключення. Перевірте інтернет і повторіть.');
        }
      }
    });
    Linking.getInitialURL().then(url => { if (url) void finishAuthorization(url); }).catch(() => {});
    const subscription = Linking.addEventListener('url', event => { void finishAuthorization(event.url); });
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || googleState !== 'connected') return;
    let active = true;
    const loadCalendars = async () => {
      setCalendarLoading(true);
      try {
        const token = await SecureStore.getItemAsync(GOOGLE_SESSION_KEY);
        if (!token) return;
        const response = await fetch(`${API_BASE_URL}/api/google/calendars`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'google_calendars_unavailable');
        if (!active) return;
        const available = Array.isArray(data.calendars)
          ? data.calendars.filter((item: GoogleCalendar) => item && typeof item.id === 'string' && typeof item.summary === 'string' && item.writable)
          : [];
        setGoogleCalendars(available);
        setSelectedCalendarId(typeof data.selected_calendar_id === 'string' ? data.selected_calendar_id : '');
        setSelectedCalendarSummary(typeof data.selected_calendar_summary === 'string' ? data.selected_calendar_summary : '');
      } catch {
        if (active) setGoogleMessage('Не вдалося завантажити список календарів. Перевірте інтернет і повторіть.');
      } finally {
        if (active) setCalendarLoading(false);
      }
    };
    void loadCalendars();
    return () => { active = false; };
  }, [googleState, calendarReloadKey]);

  useEffect(() => {
    if (Platform.OS === 'web' || googleState !== 'connected' || !selectedCalendarId || !storageReady || !syncQueueReady || syncRunning.current || syncQueue.length === 0) return;
    let active = true;
    syncRunning.current = true;
    const flushQueue = async () => {
      try {
        const token = await SecureStore.getItemAsync(GOOGLE_SESSION_KEY);
        if (!token) return;
        for (const item of syncQueue) {
          if (!active) break;
          const payload: any = { operation: item.operation, lesson_id: item.lessonId };
          if (item.operation === 'delete') {
            if (!item.eventId) {
              setSyncQueue(current => current.filter(entry => entry.lessonId !== item.lessonId));
              continue;
            }
            payload.event_id = item.eventId;
          } else {
            if (!item.lesson) continue;
            const lesson = item.lesson;
            const start = new Date(localDateTimeIso(lesson.date, lesson.time));
            const end = new Date(start.getTime() + lesson.duration * 60000);
            const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
            payload.event = {
              summary: `${lesson.type}: ${lesson.student}`,
              description: lesson.school.slice(0, 2000),
              start: { dateTime: start.toISOString(), timeZone },
              end: { dateTime: end.toISOString(), timeZone },
            };
            const knownEventId = item.eventId || googleEventIds[item.lessonId];
            if (knownEventId) payload.event_id = knownEventId;
          }
          const response = await fetch(`${API_BASE_URL}/api/google/events`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) {
            if (response.status === 401 && result.error === 'google_reauthorization_required') setGoogleMessage('Потрібно повторно підключити Google Calendar');
            else if (response.status === 409 && result.error === 'google_calendar_not_selected') setGoogleMessage('Оберіть календар Google для синхронізації');
            break;
          }
          if (item.operation === 'upsert' && typeof result.event_id === 'string') {
            setGoogleEventIds(current => ({ ...current, [item.lessonId]: result.event_id }));
          }
          if (item.operation === 'delete') {
            setGoogleEventIds(current => {
              const next = { ...current };
              delete next[item.lessonId];
              return next;
            });
          }
          setSyncQueue(current => current.filter(entry => entry.lessonId !== item.lessonId));
        }
      } catch {
        // Keep the durable queue for retry when the app returns to the foreground.
      } finally {
        if (active) syncRunning.current = false;
      }
    };
    void flushQueue();
    return () => { active = false; syncRunning.current = false; };
  }, [googleState, selectedCalendarId, storageReady, syncQueueReady, syncQueue, googleEventIds, syncTrigger]);

  const chooseGoogleCalendar = async (calendarId: string) => {
    setGoogleBusy(true);
    try {
      const token = await SecureStore.getItemAsync(GOOGLE_SESSION_KEY);
      if (!token) throw new Error('google_not_connected');
      const response = await fetch(`${API_BASE_URL}/api/google/calendar`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ calendar_id: calendarId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'google_calendar_selection_failed');
      setSelectedCalendarId(data.calendar_id);
      setSelectedCalendarSummary(data.calendar_summary || 'Календар Google');
      setCalendarModalVisible(false);
      setGoogleMessage('Календар для синхронізації вибрано');
    } catch {
      setGoogleMessage('Не вдалося вибрати календар. Спробуйте ще раз.');
    } finally { setGoogleBusy(false); }
  };

  const connectGoogleCalendar = async () => {
    setGoogleBusy(true);
    setGoogleMessage('');
    try {
      await Linking.openURL(`${API_BASE_URL}/api/google/oauth/start`);
      setGoogleBusy(false);
    }
    catch {
      setGoogleMessage('Не вдалося відкрити сторінку Google. Перевірте інтернет-з’єднання.');
      setGoogleState('error');
      setGoogleBusy(false);
    }
  };

  const disconnectGoogleCalendar = async () => {
    setGoogleBusy(true);
    try {
      const token = await SecureStore.getItemAsync(GOOGLE_SESSION_KEY);
      if (token) {
        const response = await fetch(`${API_BASE_URL}/api/google/disconnect`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error('google_disconnect_failed');
      }
      await SecureStore.deleteItemAsync(GOOGLE_SESSION_KEY);
      setGoogleState('disconnected');
      setGoogleEmail('');
      setGoogleMessage('Google Calendar відключено');
    } catch {
      setGoogleMessage('Не вдалося відключити Google Calendar. Спробуйте ще раз.');
    } finally { setGoogleBusy(false); }
  };

  const studentSuggestions = useMemo(() => {
    const query = normalizeStudentName(form.student);
    if (!query) return [];
    return students.filter(student => normalizeStudentName(student.name).includes(query)).slice(0, 5);
  }, [form.student, students]);
  const dayLessons = useMemo(() => lessons.filter(x => x.date === dateKey(selectedDate)).sort((a,b) => a.time.localeCompare(b.time)), [lessons, selectedDate]);
  const dayIncome = dayLessons.reduce((sum, x) => sum + Number(x.price || 0), 0);
  const dayCosts = dayLessons.reduce((sum, x) => sum + Number(x.rent || 0), 0);

  const openNew = (time?: string) => {
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    setEditing(null);
    setForm({ time: time || '09:00', duration: '60', student: '', studentPhone: '', school: '', type: 'Практичне заняття', price: '', rent: '', comment: '' });
    setModalVisible(true);
  };
  const openEdit = (lesson: Lesson) => {
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    setEditing(lesson);
    setForm({ time: lesson.time, duration: String(lesson.duration), student: lesson.student, studentPhone: lesson.studentPhone || students.find(item => normalizeStudentName(item.name) === normalizeStudentName(lesson.student))?.phone || '', school: lesson.school, type: lesson.type, price: lesson.price, rent: lesson.rent, comment: lesson.comment });
    setModalVisible(true);
  };
  const copyLesson = (lesson: Lesson) => {
    const nextDate = new Date(`${lesson.date}T12:00:00`);
    nextDate.setDate(nextDate.getDate() + 1);
    setSelectedDate(nextDate);
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    setEditing(null);
    setForm({ time: lesson.time, duration: String(lesson.duration), student: lesson.student, studentPhone: lesson.studentPhone || students.find(item => normalizeStudentName(item.name) === normalizeStudentName(lesson.student))?.phone || '', school: lesson.school, type: lesson.type, price: lesson.price, rent: lesson.rent, comment: lesson.comment });
    setModalVisible(true);
  };
  const saveLesson = () => {
    const timePattern = /^(0[7-9]|1\d|2[01]):(00|15|30|45)$/;
    const duration = Number(form.duration);
    if (!form.student.trim()) {
      Alert.alert('Потрібно вказати учня', 'Заповніть ім’я учня перед збереженням.');
      return;
    }
    if (!timePattern.test(form.time)) {
      Alert.alert('Некоректний час', 'Початок заняття має бути в межах 07:00–21:45 з кроком 15 хвилин.');
      return;
    }
    if (!Number.isFinite(duration) || duration < 15 || duration % 15 !== 0) {
      Alert.alert('Некоректна тривалість', 'Тривалість має бути не меншою за 15 хвилин і кратною 15.');
      return;
    }
    const start = minutesOf(form.time);
    const end = start + duration;
    if (end > HOUR_END * 60) {
      Alert.alert('Заняття поза графіком', 'Заняття має завершитися не пізніше 22:00.');
      return;
    }
    const sameDayLessons = lessons.filter(item => item.date === dateKey(selectedDate) && item.id !== editing?.id);
    const conflict = sameDayLessons.find(item => {
      const otherStart = minutesOf(item.time);
      const otherEnd = otherStart + item.duration;
      return start < otherEnd && end > otherStart;
    });
    if (conflict) {
      const latestStart = HOUR_END * 60 - duration;
      const candidates: number[] = [];
      for (let candidate = HOUR_START * 60; candidate <= latestStart; candidate += 15) {
        const candidateEnd = candidate + duration;
        const isFree = sameDayLessons.every(item => {
          const otherStart = minutesOf(item.time);
          const otherEnd = otherStart + item.duration;
          return candidate >= otherEnd || candidateEnd <= otherStart;
        });
        if (isFree) candidates.push(candidate);
      }
      const nearest = candidates
        .sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || a - b)
        .slice(0, 3)
        .map(value => `${pad(Math.floor(value / 60))}:${pad(value % 60)}`);
      setTimeSuggestions(nearest);
      setTimeConflictDetected(true);
      return;
    }
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    const studentName = form.student.trim().replace(/\\s+/g, ' ');
    const normalizedName = normalizeStudentName(studentName);
    const existingStudent = students.find(item => normalizeStudentName(item.name) === normalizedName);
    const studentPhone = form.studentPhone.trim() || existingStudent?.phone || '';
    const lesson: Lesson = {
      id: editing?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      date: dateKey(selectedDate), time: form.time, duration,
      student: studentName, studentPhone, school: form.school.trim() || 'Без мотошколи',
      color: editing?.color || COLORS[lessons.filter(x => x.school === form.school).length % COLORS.length],
      type: form.type, price: form.price, rent: form.rent, comment: form.comment
    };
    setStudents(prev => {
      const index = prev.findIndex(item => normalizeStudentName(item.name) === normalizedName);
      const record = { id: index >= 0 ? prev[index].id : normalizedName, name: studentName, phone: studentPhone };
      return index >= 0 ? prev.map((item, i) => i === index ? record : item) : [...prev, record];
    });
    setLessons(prev => editing ? prev.map(x => x.id === editing.id ? lesson : x) : [...prev, lesson]);
    if (Platform.OS !== 'web') {
      setSyncQueue(prev => [...prev.filter(item => item.lessonId !== lesson.id), {
        lessonId: lesson.id, operation: 'upsert', lesson, eventId: googleEventIds[lesson.id],
      }]);
    }
    setModalVisible(false);
  };
  const deleteLesson = () => {
    if (editing) {
      const lessonId = editing.id;
      setLessons(prev => prev.filter(x => x.id !== lessonId));
      if (Platform.OS !== 'web' && selectedCalendarId && googleState === 'connected') {
        const eventId = googleEventIds[lessonId];
        setSyncQueue(prev => {
          const next = prev.filter(item => item.lessonId !== lessonId);
          return eventId ? [...next, { lessonId, operation: 'delete', eventId }] : next;
        });
      }
    }
    setModalVisible(false);
  };
  const changeDay = (delta: number) => setSelectedDate(d => { const next = new Date(d); next.setDate(next.getDate() + delta); return next; });
  const daySwipePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, gesture) =>
      Math.abs(gesture.dx) > 36 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.35,
    onPanResponderRelease: (_event, gesture) => {
      if (Math.abs(gesture.dx) > 55 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25) {
        changeDay(gesture.dx < 0 ? 1 : -1);
      }
    },
  }), []);
  const setField = (key: keyof typeof form, value: string) => {
    if (key === 'time' || key === 'duration') { setTimeSuggestions([]); setTimeConflictDetected(false); }
    setForm(prev => ({ ...prev, [key]: value }));
  };
  const cycleTheme = () => setThemeMode(mode => mode === 'system' ? 'dark' : mode === 'dark' ? 'light' : 'system');
  const themeLabel = themeMode === 'system' ? 'Авто' : themeMode === 'dark' ? 'Темна' : 'Світла';

  return (
    <SafeAreaView style={[styles.safe, {backgroundColor:palette.page}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={palette.page} />
      <View style={styles.page}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logo}><Text style={styles.logoText}>M</Text></View>
            <View><Text style={styles.eyebrow}>MOTO INSTRUCTOR</Text><Text style={[styles.heading,{color:palette.text}]}>Розклад занять</Text></View>
          </View>
          <View style={styles.headerActions}><Pressable accessibilityRole="button" accessibilityLabel={`Тема: ${themeLabel}. Натисніть, щоб змінити`} style={[styles.themeButton,{backgroundColor:palette.button,borderColor:palette.border}]} onPress={cycleTheme}><Text style={[styles.themeButtonText,{color:palette.text}]}>{isDark ? "☾" : "☀"}</Text></Pressable><Pressable style={styles.primaryButton} onPress={() => openNew()}><Text style={styles.primaryButtonText}>＋ Заняття</Text></Pressable></View>
        </View>

        {Platform.OS !== 'web' ? <View style={[styles.googlePanel,{backgroundColor:palette.panel,borderColor:palette.border}]}>
          <View style={styles.googleInfo}>
            <Text style={[styles.googleTitle,{color:palette.text}]}>Google Calendar</Text>
            <Text style={[styles.googleSubtitle,{color:palette.muted}]}>{googleState === 'checking' ? 'Перевіряємо підключення…' : googleState === 'connected' ? `${googleEmail || 'Підключено'} · ${selectedCalendarSummary || 'Календар не вибрано'}${syncQueue.length ? ` · Очікує синхронізації: ${syncQueue.length}` : ''}` : googleState === 'error' ? (googleMessage || 'Помилка підключення') : (googleMessage || 'Не підключено')}</Text>
          </View>
          {googleBusy || googleState === 'checking' ? <ActivityIndicator color="#176B55" /> : googleState === 'connected' ?
            <View style={styles.googleActions}>
              <Pressable style={styles.googleButton} onPress={() => setCalendarModalVisible(true)}><Text style={styles.googleButtonText}>Обрати календар</Text></Pressable>
              <Pressable style={[styles.googleButton,{backgroundColor:palette.button}]} onPress={disconnectGoogleCalendar}><Text style={[styles.googleButtonText,{color:palette.text}]}>Відключити</Text></Pressable>
            </View> :
            <Pressable style={styles.googleButton} onPress={connectGoogleCalendar}><Text style={styles.googleButtonText}>Підключити</Text></Pressable>}
        </View> : null}

        <View style={[styles.datePanel,{backgroundColor:palette.panel,borderColor:palette.border}]}>
          <View style={styles.dateControls}>
            <Pressable style={[styles.arrowButton,{backgroundColor:palette.button}]} onPress={() => changeDay(-1)}><Text style={[styles.arrowText,{color:palette.text}]}>‹</Text></Pressable>
            <View style={styles.dateTextWrap}><Text style={[styles.dateTitle,{color:palette.text}]}>{prettyDate(selectedDate)}</Text><Text style={[styles.dateSubtitle,{color:palette.muted}]}>Ваш робочий день</Text></View>
            <Pressable style={styles.arrowButton} onPress={() => changeDay(1)}><Text style={styles.arrowText}>›</Text></Pressable>
            <Pressable style={[styles.todayButton,{borderColor:palette.border}]} onPress={() => setSelectedDate(new Date())}><Text style={[styles.todayText,{color:palette.text}]}>Сьогодні</Text></Pressable>
          </View>
          <View style={[styles.stats,{borderTopColor:palette.border}]}>
            <View style={styles.stat}><Text style={styles.statLabel}>ЗАНЯТЬ</Text><Text style={[styles.statValue,{color:palette.text}]}>{dayLessons.length}</Text></View>
            <View style={styles.statDivider} />
            <View style={styles.stat}><Text style={styles.statLabel}>ДОХІД</Text><Text style={[styles.statValue,{color:palette.text}]}>{money(String(dayIncome))} ₴</Text></View>
            <View style={styles.statDivider} />
            <View style={styles.stat}><Text style={styles.statLabel}>ВИТРАТИ</Text><Text style={[styles.statValue,{color:palette.text}]}>{money(String(dayCosts))} ₴</Text></View>
            <View style={styles.statDivider} />
            <View style={styles.stat}><Text style={styles.statLabel}>ЧИСТИЙ ДОХІД</Text><Text style={[styles.statValue, {color:'#0F9D78'}]}>{money(String(dayIncome-dayCosts))} ₴</Text></View>
          </View>
        </View>

        <View style={styles.calendarHeader}><Text style={[styles.sectionTitle,{color:palette.text}]}>Графік дня</Text><Text style={[styles.hint,{color:palette.muted}]}>Натисніть на заняття, щоб переглянути або змінити</Text></View>
        <View {...daySwipePan.panHandlers} style={[styles.calendarShell,{backgroundColor:palette.panel,borderColor:palette.border}]}>
          <ScrollView style={styles.timelineScroll} contentContainerStyle={{height:(HOUR_END-HOUR_START)*HOUR_HEIGHT+18}} showsVerticalScrollIndicator>
            {Array.from({length:(HOUR_END-HOUR_START)*4}, (_,i) => {
              const hour=HOUR_START+Math.floor(i/4);
              const minute=(i%4)*15;
              const slotTime=`${pad(hour)}:${pad(minute)}`;
              return <Pressable key={slotTime} style={[styles.hourRow,{top:i*(HOUR_HEIGHT/4),height:HOUR_HEIGHT/4}]} onPress={() => openNew(slotTime)}>
                <Text style={[styles.hourLabel,{color:palette.muted}]}>{minute===0 ? `${pad(hour)}:00` : ''}</Text><View style={[styles.hourLine,{borderTopColor:minute!==0 ? palette.slot : palette.line}]} />
              </Pressable>;
            })}
            {dayLessons.map(lesson => {
              const offset=minutesOf(lesson.time)-HOUR_START*60;
              const top=offset/60*HOUR_HEIGHT;
              const height=Math.max(42, lesson.duration/60*HOUR_HEIGHT-5);
              // Keep legacy lessons outside working hours visible at the nearest timeline edge so they can be edited.
              const displayTop=Math.max(0, Math.min(top, (HOUR_END-HOUR_START)*HOUR_HEIGHT-height));
              return <DraggableLessonCard key={lesson.id} lesson={lesson} top={displayTop} height={height} textColor={palette.text} mutedColor={palette.muted} onOpen={() => openEdit(lesson)} onMove={newTime => {
                const newStart = minutesOf(newTime);
                const newEnd = newStart + lesson.duration;
                if (newStart < HOUR_START*60 || newEnd > HOUR_END*60) {
                  Alert.alert('Поза робочим графіком', 'Перемістити заняття можна лише в межах 07:00–22:00.');
                  return;
                }
                const conflict = lessons.find(item => item.date === lesson.date && item.id !== lesson.id && newStart < minutesOf(item.time)+item.duration && newEnd > minutesOf(item.time));
                if (conflict) {
                  Alert.alert('Час уже зайнятий', `Перетин із заняттям о ${conflict.time} (${conflict.student}).`);
                  return;
                }
                const moved = {...lesson, time:newTime};
                setLessons(prev => prev.map(item => item.id === lesson.id ? moved : item));
                if (Platform.OS !== 'web') setSyncQueue(prev => [
                  ...prev.filter(item => item.lessonId !== lesson.id),
                  { lessonId: lesson.id, operation: 'upsert', lesson: moved, eventId: googleEventIds[lesson.id] },
                ]);
              }} />;
            })}
          </ScrollView>
        </View>
        <View style={styles.footer}><View style={styles.legendDot}/><Text style={styles.footerText}>Колір картки позначає мотошколу</Text><Text style={styles.footerRight}>Дані зберігаються на цьому пристрої</Text></View>
      </View>

      <Modal visible={calendarModalVisible} transparent animationType="fade" onRequestClose={() => setCalendarModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.calendarModalCard,{backgroundColor:palette.panel}]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>GOOGLE CALENDAR</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Оберіть календар</Text></View>
              <Pressable onPress={() => setCalendarModalVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
            </View>
            <Text style={[styles.calendarModalHint,{color:palette.muted}]}>Показані календарі, у які ваш акаунт може додавати події.</Text>
            {calendarLoading ? <ActivityIndicator color="#176B55" style={{marginVertical:24}} /> : googleCalendars.length === 0 ?
              <Text style={[styles.calendarEmpty,{color:palette.muted}]}>Доступних календарів не знайдено. Спробуйте оновити список.</Text> :
              <ScrollView style={{maxHeight:340}} keyboardShouldPersistTaps="handled">
                {googleCalendars.map(calendar => <Pressable key={calendar.id} style={[styles.calendarOption,{borderColor:palette.border,backgroundColor:calendar.id === selectedCalendarId ? palette.button : 'transparent'}]} onPress={() => void chooseGoogleCalendar(calendar.id)} disabled={googleBusy}>
                  <View style={{flex:1}}>
                    <Text style={[styles.calendarOptionTitle,{color:palette.text}]}>{calendar.summary}{calendar.primary ? ' · Основний' : ''}</Text>
                    <Text style={[styles.calendarOptionMeta,{color:palette.muted}]}>{calendar.timeZone || 'Часовий пояс Google Calendar'}</Text>
                  </View>
                  {calendar.id === selectedCalendarId ? <Text style={styles.calendarSelected}>✓</Text> : null}
                </Pressable>)}
              </ScrollView>}
            <Pressable style={[styles.calendarRefreshButton,{borderColor:palette.border}]} onPress={() => setCalendarReloadKey(value => value + 1)} disabled={calendarLoading || googleBusy}>
              <Text style={[styles.calendarRefreshText,{color:palette.text}]}>Оновити список</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBackdrop}><View style={[styles.modalCard,{backgroundColor:palette.panel}]}>
          <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>{editing ? 'РЕДАГУВАННЯ' : 'НОВЕ ЗАНЯТТЯ'}</Text><Text style={[styles.modalTitle,{color:palette.text}]}>{editing ? 'Деталі заняття' : 'Додати до розкладу'}</Text></View><Pressable onPress={() => setModalVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable></View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.fieldLabel}>Дата нового заняття</Text>
            <View style={styles.copyDateRow}>
              <Pressable style={[styles.copyDateButton,{backgroundColor:palette.button}]} onPress={() => changeDay(-1)}><Text style={[styles.copyDateButtonText,{color:palette.text}]}>‹</Text></Pressable>
              <Text style={[styles.copyDateText,{color:palette.text}]}>{prettyDate(selectedDate)}</Text>
              <Pressable style={[styles.copyDateButton,{backgroundColor:palette.button}]} onPress={() => changeDay(1)}><Text style={[styles.copyDateButtonText,{color:palette.text}]}>›</Text></Pressable>
            </View>
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Учень *</Text>
            <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={form.student} onChangeText={v=>{ setField('student',v); if (normalizeStudentName(v) !== normalizeStudentName(form.student)) setField('studentPhone',''); }} placeholder="Ім’я та прізвище" autoCapitalize="words" />
            {studentSuggestions.length > 0 ? <View style={[styles.studentSuggestions,{backgroundColor:palette.panel,borderColor:palette.border}]}>
              {studentSuggestions.map(student => <Pressable key={student.id} style={styles.studentSuggestion} onPress={() => setForm(prev => ({...prev,student:student.name,studentPhone:student.phone}))}>
                <Text style={[styles.studentSuggestionName,{color:palette.text}]}>{student.name}</Text>
                {student.phone ? <Text style={[styles.studentSuggestionPhone,{color:palette.muted}]}>{student.phone}</Text> : null}
              </Pressable>)}
            </View> : null}
            <Text style={styles.fieldLabel}>Телефон учня</Text><TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={form.studentPhone} onChangeText={v=>setField('studentPhone',v)} placeholder="+380…" keyboardType="phone-pad" />
            <Text style={styles.fieldLabel}>Мотошкола</Text><TextInput style={styles.input} value={form.school} onChangeText={v=>setField('school',v)} placeholder="Назва мотошколи" />
            <View style={styles.fieldRow}><View style={{flex:1}}><Text style={styles.fieldLabel}>Час початку</Text><TextInput style={styles.input} value={form.time} onChangeText={v=>setField('time',v)} placeholder="09:30" /></View><View style={{flex:1}}><Text style={styles.fieldLabel}>Тривалість, хв</Text><TextInput style={styles.input} value={form.duration} onChangeText={v=>setField('duration',v)} keyboardType="numeric" placeholder="60" /></View></View>
            {timeConflictDetected ? <View style={styles.suggestionsPanel}>
              <Text style={styles.suggestionsTitle}>Цей час зайнятий. {timeSuggestions.length > 0 ? 'Найближчі вільні початки:' : 'На цей день немає вільного вікна такої тривалості.'}</Text>
              {timeSuggestions.length > 0 ? <View style={styles.suggestionsRow}>{timeSuggestions.map(time => <Pressable key={time} style={styles.suggestionButton} onPress={() => { setField('time',time); setTimeSuggestions([]); setTimeConflictDetected(false); }}><Text style={styles.suggestionText}>{time}</Text></Pressable>)}</View> : null}
              <Text style={styles.suggestionsHint}>Тривалість заняття: {form.duration} хв. Час можна змінити вручну.</Text>
            </View> : null}
            <Text style={styles.fieldLabel}>Тип заняття</Text><TextInput style={styles.input} value={form.type} onChangeText={v=>setField('type',v)} placeholder="Практика / іспит / теорія" />
            <View style={styles.fieldRow}><View style={{flex:1}}><Text style={styles.fieldLabel}>Вартість, ₴</Text><TextInput style={styles.input} value={form.price} onChangeText={v=>setField('price',v)} keyboardType="numeric" placeholder="1000" /></View><View style={{flex:1}}><Text style={styles.fieldLabel}>Оренда, ₴</Text><TextInput style={styles.input} value={form.rent} onChangeText={v=>setField('rent',v)} keyboardType="numeric" placeholder="200" /></View></View>
            <Text style={styles.fieldLabel}>Коментар</Text><TextInput style={[styles.input,{height:76,textAlignVertical:'top',backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={form.comment} onChangeText={v=>setField('comment',v)} multiline placeholder="Додаткова інформація" />
          </ScrollView>
          <View style={styles.modalActions}>{editing ? <View style={styles.editActions}><Pressable style={styles.deleteButton} onPress={deleteLesson}><Text style={styles.deleteText}>Видалити</Text></Pressable><Pressable style={styles.copyButton} onPress={() => copyLesson(editing)}><Text style={styles.copyButtonText}>Копіювати</Text></Pressable></View> : <View/>}<Pressable style={styles.saveButton} onPress={saveLesson}><Text style={styles.saveText}>Зберегти заняття</Text></Pressable></View>
        </View></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,height:'100%',backgroundColor:'#F4F6FA',overflow:'hidden'}, page:{flex:1,minHeight:0,overflow:'hidden',paddingHorizontal:22,paddingTop:14,maxWidth:1180,width:'100%',alignSelf:'center'},
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:20,gap:8},headerActions:{flexDirection:'row',alignItems:'center',gap:7},themeButton:{width:36,height:36,borderWidth:1,borderRadius:18,alignItems:'center',justifyContent:'center',padding:0},themeButtonText:{fontSize:21,fontWeight:'800',lineHeight:25},brandRow:{flexDirection:'row',alignItems:'center',gap:12},
  logo:{width:42,height:42,borderRadius:13,backgroundColor:'#15243A',alignItems:'center',justifyContent:'center'},logoText:{color:'#fff',fontSize:22,fontWeight:'800'},
  eyebrow:{fontSize:9,fontWeight:'800',letterSpacing:1.8,color:'#7A8798'},heading:{fontSize:23,fontWeight:'800',color:'#172438',marginTop:2},
  primaryButton:{backgroundColor:'#176B55',paddingHorizontal:12,paddingVertical:10,borderRadius:10},primaryButtonText:{color:'#fff',fontSize:12,fontWeight:'700'},
  googlePanel:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,paddingHorizontal:14,paddingVertical:11,borderRadius:12,borderWidth:1,marginBottom:14},googleInfo:{flex:1},googleActions:{flexDirection:'row',alignItems:'center',gap:7},googleTitle:{fontSize:12,fontWeight:'800'},googleSubtitle:{fontSize:10,marginTop:3},googleButton:{backgroundColor:'#176B55',paddingHorizontal:13,paddingVertical:9,borderRadius:8},googleButtonText:{color:'#fff',fontSize:11,fontWeight:'800'},
  calendarModalCard:{width:'100%',maxWidth:440,maxHeight:'85%',backgroundColor:'#fff',borderRadius:18,padding:20},calendarModalHint:{fontSize:12,lineHeight:18,marginBottom:12},calendarEmpty:{fontSize:13,textAlign:'center',paddingVertical:24},calendarOption:{flexDirection:'row',alignItems:'center',gap:12,padding:13,borderWidth:1,borderRadius:10,marginBottom:8},calendarOptionTitle:{fontSize:13,fontWeight:'800'},calendarOptionMeta:{fontSize:10,marginTop:4},calendarSelected:{fontSize:18,fontWeight:'900',color:'#176B55'},calendarRefreshButton:{alignSelf:'flex-end',marginTop:10,paddingHorizontal:13,paddingVertical:9,borderRadius:8,borderWidth:1},calendarRefreshText:{fontSize:11,fontWeight:'800'},
  datePanel:{backgroundColor:'#fff',borderRadius:16,padding:18,borderWidth:1,borderColor:'#E7EBF1',marginBottom:20},
  dateControls:{flexDirection:'row',alignItems:'center',gap:12},arrowButton:{width:34,height:34,borderRadius:9,backgroundColor:'#F1F4F8',alignItems:'center',justifyContent:'center'},arrowText:{fontSize:25,color:'#334155',lineHeight:29},
  dateTextWrap:{flex:1},dateTitle:{fontSize:16,fontWeight:'800',color:'#172438',textTransform:'capitalize'},dateSubtitle:{fontSize:11,color:'#8A96A6',marginTop:3},
  todayButton:{borderWidth:1,borderColor:'#DDE4EC',paddingHorizontal:12,paddingVertical:8,borderRadius:9},todayText:{fontSize:12,fontWeight:'700',color:'#344256'},
  stats:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:18,paddingTop:16,borderTopWidth:1,borderTopColor:'#EEF1F5',gap:8},stat:{flex:1},statLabel:{fontSize:9,fontWeight:'800',letterSpacing:1,color:'#929EAD'},statValue:{fontSize:17,fontWeight:'800',color:'#1C2B40',marginTop:5},statDivider:{width:1,height:30,backgroundColor:'#E9EDF2'},
  calendarHeader:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',marginBottom:10},sectionTitle:{fontSize:17,fontWeight:'800',color:'#172438'},hint:{fontSize:11,color:'#8A96A6'},
  calendarShell:{flex:1,minHeight:0,flexShrink:1,backgroundColor:'#fff',borderRadius:14,borderWidth:1,borderColor:'#E7EBF1',overflow:'hidden'},timelineScroll:{flex:1},hourRow:{position:'absolute',left:0,right:0,flexDirection:'row',alignItems:'flex-start'},hourLabel:{width:68,textAlign:'right',paddingRight:13,paddingTop:0,fontSize:11,color:'#8793A3',fontWeight:'600'},hourLine:{flex:1,borderTopWidth:1,borderTopColor:'#EDF0F4',height:1},
  lessonCard:{position:'absolute',right:12,borderLeftWidth:4,borderRadius:8,paddingHorizontal:10,paddingVertical:6,overflow:'hidden'},lessonTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},lessonTime:{fontSize:10,fontWeight:'800'},lessonSchool:{fontSize:10,color:'#5F6D7E',fontWeight:'600'},lessonStudent:{fontSize:13,fontWeight:'800',color:'#172438',marginTop:3},lessonType:{fontSize:10,color:'#536174',marginTop:2},lessonComment:{fontSize:10,color:'#64748B',marginTop:2},
  footer:{height:34,flexDirection:'row',alignItems:'center',gap:7},legendDot:{width:8,height:8,borderRadius:4,backgroundColor:'#176B55'},footerText:{fontSize:10,color:'#7C8999'},footerRight:{marginLeft:'auto',fontSize:10,color:'#A0AAB7'},
  modalBackdrop:{flex:1,backgroundColor:'rgba(12,23,38,0.48)',justifyContent:'center',alignItems:'center',padding:16},modalCard:{width:'100%',maxWidth:480,maxHeight:'92%',backgroundColor:'#fff',borderRadius:18,padding:20},modalHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:14},modalEyebrow:{fontSize:9,fontWeight:'800',letterSpacing:1.4,color:'#176B55'},modalTitle:{fontSize:21,fontWeight:'800',color:'#172438',marginTop:3},closeButton:{fontSize:30,color:'#8390A0',paddingHorizontal:6},
  fieldLabel:{fontSize:11,fontWeight:'700',color:'#526174',marginBottom:6,marginTop:10},input:{borderWidth:1,borderColor:'#DDE4EC',borderRadius:9,paddingHorizontal:12,paddingVertical:10,fontSize:14,color:'#172438',backgroundColor:'#FBFCFD'},fieldRow:{flexDirection:'row',gap:12},
  studentSuggestions:{borderWidth:1,borderRadius:9,marginTop:5,overflow:'hidden'},studentSuggestion:{paddingHorizontal:12,paddingVertical:9,borderBottomWidth:1,borderBottomColor:'#E7EBF1'},studentSuggestionName:{fontSize:13,fontWeight:'700'},studentSuggestionPhone:{fontSize:11,marginTop:2},suggestionsPanel:{marginTop:12,padding:12,borderRadius:10,backgroundColor:'#EAF5F0',borderWidth:1,borderColor:'#B8DDCB'},suggestionsTitle:{fontSize:12,fontWeight:'800',color:'#174D3D'},suggestionsRow:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:9},suggestionButton:{backgroundColor:'#176B55',paddingHorizontal:14,paddingVertical:9,borderRadius:8},suggestionText:{fontSize:13,fontWeight:'800',color:'#FFFFFF'},suggestionsHint:{fontSize:10,color:'#547467',marginTop:7},copyDateRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,borderWidth:1,borderColor:'#DDE4EC',borderRadius:9,padding:6},copyDateButton:{width:34,height:34,borderRadius:8,alignItems:'center',justifyContent:'center'},copyDateButtonText:{fontSize:24,fontWeight:'700'},copyDateText:{flex:1,textAlign:'center',fontSize:12,fontWeight:'700',textTransform:'capitalize'},editActions:{flexDirection:'row',alignItems:'center',gap:2},copyButton:{paddingHorizontal:10,paddingVertical:11,borderRadius:9,backgroundColor:'#EAF5F0'},copyButtonText:{color:'#176B55',fontWeight:'800',fontSize:12},modalActions:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:16,gap:10},saveButton:{backgroundColor:'#176B55',paddingHorizontal:16,paddingVertical:12,borderRadius:10},saveText:{color:'#fff',fontWeight:'800',fontSize:12},deleteButton:{paddingHorizontal:12,paddingVertical:11},deleteText:{color:'#C2413B',fontWeight:'700',fontSize:12}
});