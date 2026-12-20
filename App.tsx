import { normalizeStudentName, matchStudentNameInTranscript, lessonProgressUnits, formatCourseUnits, getLessonTypeForLesson, getCourseCycles, renumberLocalCourseLessons, getChronologicalOneOffLessonNumbers } from './src/courseProgress';
import { findOverlappingLessons } from './src/schedulingConflicts';
import { snapCalendarTapTime } from './src/calendarTime';
import { getSchoolScheduleBounds } from './src/schoolScheduleRange';
import { canCreatePersonalLessons } from './src/personalContext';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  ActivityIndicator, Alert, Animated, AppState, Image, Linking, Modal, PanResponder, Platform, Pressable, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Text as NativeText, TextInput as NativeTextInput, View, useColorScheme
} from 'react-native';
import * as Notifications from 'expo-notifications';
import LocalBackupSettings from './src/LocalBackupSettings';
import LocalBackupBootstrap from './src/LocalBackupBootstrap';
import type { BackupPayload } from './src/localBackupFormat';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { UiLanguage, setLocale, getLocale, t, getDeviceUiLanguage, loadUiLanguage, saveUiLanguage } from './src/i18n';
import { authorizeGoogleCalendar, authorizeGoogleIdentity, clearGoogleIdentityToken } from './modules/google-calendar-auth/src/GoogleCalendarAuth';
import { signInWithGoogleAccessToken, MobileSignInResult } from './src/mobileAuth';
import { fetchInstructorCalendarChanges, InstructorCalendarLesson, updateRemoteLesson, fetchInstructorDirectory, type InstructorDirectorySchool, fetchLessonSlotSettings, fetchRemoteLearningCatalog, updateInstructorSchoolColor, fetchLessonTimeChangeNotifications, markLessonTimeChangeNotificationsRead } from './src/instructorApi';
import { deleteOwnedGoogleCalendarEvent, deleteRemoteGoogleCalendarEvent, getGoogleAccountEmail, listWritableGoogleCalendars, stableGoogleEventId, upsertGoogleCalendarEvent, upsertRemoteGoogleCalendarEvent } from './src/googleCalendarApi';

const Text = (props: React.ComponentProps<typeof NativeText>) => <NativeText {...props}>{React.Children.map(props.children, child => typeof child === 'string' ? t(child) : child)}</NativeText>;
const TextInput = (props: React.ComponentProps<typeof NativeTextInput>) => <NativeTextInput {...props} placeholder={props.placeholder ? t(props.placeholder) : props.placeholder} placeholderTextColor={props.placeholderTextColor || '#8A96A6'} />;
const localizedAlert = (title: string, message?: string, buttons?: any[]) => Alert.alert(t(title), message ? t(message) : undefined, buttons?.map(button => ({ ...button, text: button.text ? t(button.text) : button.text })));


type LessonStatus = 'scheduled' | 'completed' | 'no_show' | 'cancelled' | 'needs_confirmation';
type Lesson = {
  id: string; date: string; time: string; duration: number; student: string;
  school: string; color: string; type: string; price: string; rent: string; comment: string; studentPhone?: string; schoolId?: string; schoolSource?: 'manual' | 'organization';
  status?: LessonStatus; typeId?: string; courseCycleId?: string; courseLessonNumber?: number; courseLengthSnapshot?: number;
  paymentReceived?: boolean; receivedAmount?: string;
  isServer?: boolean; serverLessonId?: string; serverStudentId?: string; organizationId?: string; courseNameSnapshot?: string;
  serverCourseTotal?: number; serverCourseCompleted?: number; serverCoursePaid?: number; serverCourseClosed?: boolean; serverCourseStatus?: string;
};

type StudentContactAction = 'call' | 'viber' | 'telegram';

function StudentContactIcon({ action, color, surface }: { action: StudentContactAction; color: string; surface: string }) {
  if (action === 'call') {
    return <Text style={{ width: 24, height: 24, textAlign: 'center', textAlignVertical: 'center', fontSize: 22, lineHeight: 24, color, includeFontPadding: false }}>☎</Text>;
  }
  if (action === 'viber') {
    return (
      <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 21, height: 17, borderWidth: 2, borderColor: color, borderRadius: 7, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color, fontSize: 11, lineHeight: 13, includeFontPadding: false }}>☎</Text>
        </View>
        <View style={{ position: 'absolute', left: 4, bottom: 1, width: 6, height: 6, backgroundColor: surface, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: color, transform: [{ rotate: '-18deg' }] }} />
      </View>
    );
  }
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 0, height: 0, borderTopWidth: 9, borderBottomWidth: 9, borderLeftWidth: 20, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: color, transform: [{ rotate: '-28deg' }] }} />
      <View style={{ position: 'absolute', width: 2, height: 12, backgroundColor: surface, transform: [{ rotate: '48deg' }], top: 5, left: 11 }} />
    </View>
  );
}
type Student = { id: string; name: string; phone: string; telegram?: string };
type CoursePayment = { paidLessons: number; closed?: boolean };
const COURSE_PAYMENTS_KEY = 'instructor-pro-course-payments-v1';
type School = { id: string; name: string; color: string; active: boolean; source: 'manual' | 'organization'; organizationId?: string; schoolId?: string };
const isOrganizationSchool = (school: Partial<School>) => school.source === 'organization' && typeof school.organizationId === 'string' && school.organizationId.length > 0 && typeof school.schoolId === 'string' && school.schoolId.length > 0 && school.id === school.organizationId + ':' + school.schoolId;
type LessonType = { id: string; name: string; courseLength?: number; active: boolean; archived?: boolean; organizationId?: string; organizationName?: string; defaultDurationMinutes?: number | null; priceAmount?: string | null; currency?: string; schoolIds?: string[]; isServer?: boolean };
type CourseTemplateCache = { id: string; name: string; totalLessons: number; lessonTypeId: string | null; active: boolean; organizationId: string; organizationName: string; schoolIds: string[] };
const SCHOOLS_KEY = 'moto-instructor-schools-v1';
const LESSON_TYPES_KEY = 'moto-instructor-lesson-types-v1';
const COURSE_TEMPLATES_KEY = 'moto-instructor-course-templates-v1';
const CLEARED_SCHOOL_CATALOGS_KEY = 'moto-instructor-cleared-school-catalogs-v1';
const STUDENTS_KEY = 'moto-instructor-students-v1';
const SERVER_CALENDAR_CACHE_KEY = 'moto-instructor-server-calendar-cache-v2';
const SERVER_CALENDAR_CURSOR_KEY = 'moto-instructor-server-calendar-cursor-v2';
const SERVER_GOOGLE_MAP_KEY = 'moto-instructor-server-google-map-v1';
const SERVER_GOOGLE_QUEUE_KEY = 'moto-instructor-server-google-queue-v1';
type ServerGoogleQueueItem = { key: string; organizationId: string; lessonId: string; localLessonId?: string; operation: 'upsert' | 'delete' };



type PhoneCountry = { code: string; name: string; flag: string; length: number; groups: number[] };
const PHONE_COUNTRIES: PhoneCountry[] = [
  {code:'380',name:'Україна',flag:'🇺🇦',length:9,groups:[2,3,2,2]},
  {code:'1',name:'США / Канада',flag:'🇺🇸',length:10,groups:[3,3,4]},
  {code:'44',name:'Велика Британія',flag:'🇬🇧',length:10,groups:[4,3,3]},
  {code:'49',name:'Німеччина',flag:'🇩🇪',length:11,groups:[3,4,4]},
  {code:'33',name:'Франція',flag:'🇫🇷',length:9,groups:[1,2,2,2,2]},
  {code:'48',name:'Польща',flag:'🇵🇱',length:9,groups:[3,3,3]},
  {code:'420',name:'Чехія',flag:'🇨🇿',length:9,groups:[3,3,3]},
  {code:'421',name:'Словаччина',flag:'🇸🇰',length:9,groups:[3,3,3]},
  {code:'40',name:'Румунія',flag:'🇷🇴',length:10,groups:[3,3,4]},
  {code:'373',name:'Молдова',flag:'🇲🇩',length:8,groups:[2,3,3]},
  {code:'39',name:'Італія',flag:'🇮🇹',length:10,groups:[3,3,4]},
  {code:'34',name:'Іспанія',flag:'🇪🇸',length:9,groups:[3,2,2,2]},
  {code:'351',name:'Португалія',flag:'🇵🇹',length:9,groups:[3,3,3]},
  {code:'31',name:'Нідерланди',flag:'🇳🇱',length:9,groups:[2,3,4]},
  {code:'32',name:'Бельгія',flag:'🇧🇪',length:9,groups:[3,2,2,2]},
  {code:'43',name:'Австрія',flag:'🇦🇹',length:10,groups:[3,3,4]},
  {code:'41',name:'Швейцарія',flag:'🇨🇭',length:9,groups:[2,3,4]},
  {code:'46',name:'Швеція',flag:'🇸🇪',length:9,groups:[2,3,2,2]},
  {code:'47',name:'Норвегія',flag:'🇳🇴',length:8,groups:[3,2,3]},
  {code:'45',name:'Данія',flag:'🇩🇰',length:8,groups:[2,2,2,2]},
  {code:'358',name:'Фінляндія',flag:'🇫🇮',length:10,groups:[2,4,4]},
  {code:'370',name:'Литва',flag:'🇱🇹',length:8,groups:[3,5]},
  {code:'371',name:'Латвія',flag:'🇱🇻',length:8,groups:[2,3,3]},
  {code:'372',name:'Естонія',flag:'🇪🇪',length:8,groups:[4,4]},
  {code:'7',name:'Казахстан / інші мережі +7',flag:'🇰🇿',length:10,groups:[3,3,2,2]},
  {code:'90',name:'Туреччина',flag:'🇹🇷',length:10,groups:[3,3,2,2]},
  {code:'971',name:'ОАЕ',flag:'🇦🇪',length:9,groups:[2,3,4]},
  {code:'972',name:'Ізраїль',flag:'🇮🇱',length:9,groups:[2,3,4]},
  {code:'995',name:'Грузія',flag:'🇬🇪',length:9,groups:[3,2,2,2]},
  {code:'374',name:'Вірменія',flag:'🇦🇲',length:8,groups:[2,2,4]},
  {code:'994',name:'Азербайджан',flag:'🇦🇿',length:9,groups:[2,3,2,2]},
  {code:'81',name:'Японія',flag:'🇯🇵',length:10,groups:[2,4,4]},
  {code:'82',name:'Південна Корея',flag:'🇰🇷',length:10,groups:[2,4,4]},
  {code:'86',name:'Китай',flag:'🇨🇳',length:11,groups:[3,4,4]},
  {code:'91',name:'Індія',flag:'🇮🇳',length:10,groups:[5,5]},
  {code:'61',name:'Австралія',flag:'🇦🇺',length:9,groups:[3,3,3]},
  {code:'64',name:'Нова Зеландія',flag:'🇳🇿',length:9,groups:[3,3,3]},
  {code:'55',name:'Бразилія',flag:'🇧🇷',length:11,groups:[2,5,4]},
  {code:'52',name:'Мексика',flag:'🇲🇽',length:10,groups:[2,4,4]},
  {code:'27',name:'Південна Африка',flag:'🇿🇦',length:9,groups:[2,3,4]},
  {code:'20',name:'Єгипет',flag:'🇪🇬',length:10,groups:[2,4,4]},
];
const formatPhone = (value: string, country: PhoneCountry) => {
  let digits = value.replace(/\D/g, '');
  const dial = country.code;
  if (digits.startsWith(dial)) digits = digits.slice(dial.length);
  if (country.code === '380' && digits.startsWith('0')) digits = digits.slice(1);
  digits = digits.slice(0, country.length);
  const parts: string[] = [];
  let offset = 0;
  for (const size of country.groups) {
    if (offset >= digits.length) break;
    parts.push(digits.slice(offset, offset + size));
    offset += size;
  }
  return digits ? `+${dial} ${parts.join(' ')}` : '';
};
const findPhoneCountry = (value: string) => {
  const digits = value.replace(/\D/g, '');
  return [...PHONE_COUNTRIES].sort((a,b) => b.code.length-a.code.length).find(country => digits.startsWith(country.code)) || PHONE_COUNTRIES[0];
};

// Voice entry fills the lesson form; saving remains an explicit instructor action.
type VoiceLessonFields = Partial<{ time: string; duration: string; student: string; school: string; type: string; price: string; rent: string }>;
function parseVoiceLessonTranscript(transcript: string, students: Student[], schools: School[], lessonTypes: LessonType[]) {
  const text = transcript.trim();
  const lower = text.toLowerCase();
  const fields: VoiceLessonFields = {};
  let date: string | undefined;
  const today = new Date();
  const nextDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (/(?:^|\s)післязавтра(?=\s|$|[,.;])/.test(lower)) nextDate.setDate(nextDate.getDate() + 2);
  else if (/(?:^|\s)завтра(?=\s|$|[,.;])/.test(lower)) nextDate.setDate(nextDate.getDate() + 1);
  else if (/(?:^|\s)сьогодні(?=\s|$|[,.;])/.test(lower)) nextDate.setDate(nextDate.getDate());
  else {
    const numericDate = lower.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
    const months: Record<string,number> = {січня:0,лютого:1,березня:2,квітня:3,травня:4,червня:5,липня:6,серпня:7,вересня:8,жовтня:9,листопада:10,грудня:11};
    const namedDate = lower.match(/\b(\d{1,2})\s+(січня|лютого|березня|квітня|травня|червня|липня|серпня|вересня|жовтня|листопада|грудня)(?=\s|$|[,.;])/);
    if (numericDate) {
      let year = numericDate[3] ? Number(numericDate[3]) : today.getFullYear();
      if (year < 100) year += 2000;
      nextDate.setFullYear(year, Number(numericDate[2]) - 1, Number(numericDate[1]));
    } else if (namedDate) {
      nextDate.setFullYear(today.getFullYear(), months[namedDate[2]], Number(namedDate[1]));
      if (nextDate.getTime() < today.setHours(0,0,0,0)) nextDate.setFullYear(nextDate.getFullYear() + 1);
    }
  }
  if (/(?:^|\s)(сьогодні|завтра|післязавтра)(?=\s|$|[,.;])/.test(lower) || /\b\d{1,2}[./]\d{1,2}/.test(lower) || /\b\d{1,2}\s+(січня|лютого|березня|квітня|травня|червня|липня|серпня|вересня|жовтня|листопада|грудня)(?=\s|$|[,.;])/.test(lower)) {
    date = `${nextDate.getFullYear()}-${String(nextDate.getMonth()+1).padStart(2,'0')}-${String(nextDate.getDate()).padStart(2,'0')}`;
  }
  const timePattern = /(?:^|\s)(?:(?:о|об)\s*([01]?\d|2[0-3])(?:(?:[:.])([0-5]\d)|\s+([0-5]\d))?|([01]?\d|2[0-3]):([0-5]\d))\s*(ранку|дня|вечора)?(?!\s*(?:занять|хв|год|днів)(?:\s|$))/;
  const timeMatch = lower.match(timePattern);
  if (timeMatch) {
    let hour = Number(timeMatch[1] || timeMatch[4]);
    const minute = Number(timeMatch[2] || timeMatch[3] || timeMatch[5] || 0);
    if (timeMatch[6] === 'вечора' && hour < 12) hour += 12;
    if (timeMatch[6] === 'ранку' && hour === 12) hour = 0;
    if (hour >= 7 && hour <= 21 && minute % 15 === 0) fields.time = `${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
  }
  let duration: number | undefined;
  if (/півтори\s+год/.test(lower)) duration = 90;
  else if (/пів\s+год/.test(lower)) duration = 30;
  else if (/дві\s+год/.test(lower)) duration = 120;
  else {
    const hoursAndMinutes = lower.match(/(\d+(?:[,.]\d+)?)\s*(?:год|годин|години|годину)(?:\s+(\d+)\s*(?:хв|хвилин))?/);
    if (hoursAndMinutes) duration = Math.round(Number(hoursAndMinutes[1].replace(',','.')) * 60) + Number(hoursAndMinutes[2] || 0);
    else {
      const minutes = lower.match(/(\d+)\s*(?:хв|хвилин|хвилини|хвилину)(?=\s|$|[,.;])/);
      if (minutes) duration = Number(minutes[1]);
    }
  }
  if (duration && duration >= 15 && duration <= 480 && duration % 15 === 0) fields.duration = String(duration);
  const rentMatch = lower.match(/оренд[а-яіїєґ]*(?:\s+мотоцикла)?\s*(?:[-:]|становить|за)?\s*(\d[\d\s]{0,7})\s*(?:грн|гривень|гривні|₴)?/);
  if (rentMatch) fields.rent = rentMatch[1].replace(/\s/g,'');
  const priceMatch = lower.match(/(?:вартість|ціна|оплата|за заняття)\s*(?:[-:]|становить)?\s*(\d[\d\s]{0,7})\s*(?:грн|гривень|гривні|₴)?/);
  if (priceMatch) fields.price = priceMatch[1].replace(/\s/g,'');
  const matchedStudentName = matchStudentNameInTranscript(text, students);
  if (matchedStudentName) fields.student = matchedStudentName;
  else {
    const nameMatch = text.match(/(?:учень|учениця|учня|ученицю)\s+([А-ЯІЇЄҐA-Z][а-яіїєґА-ЯІЇЄҐa-zA-Z'’ʼ-]*(?:\s+[А-ЯІЇЄҐA-Z][а-яіїєґА-ЯІЇЄҐa-zA-Z'’ʼ-]*){0,2})(?=\s+(?:сьогодні|завтра|післязавтра|о|об|на|тривалістю|вартість|ціна|оренда|мотошкола|школа|тип|курс)(?=\s|$)|[,.;]|$)/i);
    if (nameMatch) fields.student = nameMatch[1].trim();
  }
  const activeLocalSchools = schools.filter(item => item.active && item.source === 'manual');
  const matchedSchool = activeLocalSchools.find(item => lower.includes(item.name.toLowerCase()));
  if (matchedSchool) fields.school = matchedSchool.name;
  else if (activeLocalSchools.length === 1) fields.school = activeLocalSchools[0].name;
  const activeTypes = lessonTypes.filter(item => item.active);
  const matchedType = activeTypes.slice().sort((a,b) => b.name.length-a.name.length).find(item => lower.includes(item.name.toLowerCase()));
  if (matchedType) fields.type = matchedType.name;
  else if (activeTypes.length === 1) fields.type = activeTypes[0].name;
  return { fields, date };
}



function getLessonTypeLabel(lesson: Lesson, lessonTypes: LessonType[]) {
  const type = getLessonTypeForLesson(lesson, lessonTypes);
  return type ? t(type.name) : lesson.type;
}
function migrateLegacyCourseCycles(lessons: Lesson[], lessonTypes: LessonType[]): Lesson[] {
  const lengths = new Map(lessonTypes.filter(item => item.courseLength).map(item => [item.id, item.courseLength as number]));
  const typeByName = new Map(lessonTypes.map(item => [item.name, item]));
  const withTypeIds = lessons.map(lesson => {
    if (lesson.typeId) return lesson;
    const match = typeByName.get(lesson.type);
    return match ? { ...lesson, typeId: match.id } : lesson;
  });
  const ownersByCycleId = new Map<string, Set<string>>();
  withTypeIds.forEach(lesson => {
    const typeId = lesson.typeId || typeByName.get(lesson.type)?.id;
    if (!typeId || !lengths.has(typeId) || !lesson.courseCycleId) return;
    const owner = `${normalizeStudentName(lesson.student)}::${typeId}`;
    if (!ownersByCycleId.has(lesson.courseCycleId)) ownersByCycleId.set(lesson.courseCycleId, new Set());
    ownersByCycleId.get(lesson.courseCycleId)!.add(owner);
  });
  const invalidCycleIds = new Set(Array.from(ownersByCycleId.entries()).filter(([,owners]) => owners.size > 1).map(([id]) => id));
  const groups = new Map<string, Lesson[]>();
  withTypeIds.forEach(lesson => {
    const typeId = lesson.typeId || typeByName.get(lesson.type)?.id;
    if (!typeId || !lengths.has(typeId) || (lesson.courseCycleId && !invalidCycleIds.has(lesson.courseCycleId))) return;
    const key = `${normalizeStudentName(lesson.student)}::${typeId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(lesson);
  });
  if (!groups.size) return withTypeIds;
  const assignments = new Map<string, string>();
  groups.forEach((items, key) => {
    const length = lengths.get(items[0].typeId || typeByName.get(items[0].type)?.id || '')!;
    items.sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
    let cycleItems: Lesson[] = [];
    const flush = () => {
      if (!cycleItems.length) return;
      const cycleId = `migrated-${encodeURIComponent(key)}-${cycleItems[0].id}`;
      cycleItems.forEach(item => assignments.set(item.id, cycleId));
      cycleItems = [];
    };
    items.forEach(item => {
      if (cycleItems.filter(entry => entry.status === 'completed').length >= length && !['cancelled','no_show'].includes(item.status || 'scheduled')) flush();
      cycleItems.push(item);
    });
    flush();
  });
  return withTypeIds.map(lesson => {
    const cycleId = assignments.get(lesson.id);
    return cycleId ? { ...lesson, courseCycleId: cycleId } : lesson;
  });
}




const HOUR_START = 7;
const HOUR_END = 22;
const HOUR_HEIGHT = 72;
const COLORS = ['#2563EB', '#0F9D78', '#D97706', '#8B5CF6', '#DB2777', '#0891B2', '#65A30D', '#EA580C', '#7C3AED', '#BE123C', '#0D9488', '#4F46E5'];
const SCHOOL_COLORS = ['#2563EB', '#0F9D78', '#D97706', '#8B5CF6', '#DB2777', '#0891B2', '#475569', '#92400E'];
const DEFAULT_LESSON_COLOR = '#64748B';
const STORAGE_KEY = 'moto-instructor-lessons-v1';
const THEME_KEY = 'moto-instructor-theme-v1';
const PERSONAL_SLOT_STEP_KEY = 'moto-instructor-personal-slot-step-v1';
const PERSONAL_DISPLAY_RANGE_KEY = 'moto-instructor-personal-display-range-v1';
const MOBILE_SESSION_KEY = 'instructor-pro-mobile-session-v1';
const GOOGLE_CONNECTED_KEY = 'instructor-pro-google-calendar-connected-v1';
const GOOGLE_CALENDAR_ID_KEY = 'instructor-pro-google-calendar-id-v1';
const GOOGLE_CALENDAR_SUMMARY_KEY = 'instructor-pro-google-calendar-summary-v1';

const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const prettyDate = (d: Date) => d.toLocaleDateString(getLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const minutesOf = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const money = (value: string) => Number(value || 0).toLocaleString(getLocale());

type GoogleCalendar = { id: string; summary: string; primary?: boolean; writable: boolean; timeZone?: string };
type SyncQueueItem = { lessonId: string; operation: 'upsert' | 'delete'; lesson?: Lesson; eventId?: string };
const SYNC_QUEUE_KEY = 'moto-instructor-google-sync-queue-v1';
const EVENT_IDS_KEY = 'moto-instructor-google-event-ids-v1';
const LOCAL_NOTIFICATIONS_KEY = 'moto-instructor-local-notifications-v1';
function localDateTimeIso(date: string, time: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).toISOString();
}

type LessonCardProps = {
  lesson: Lesson; lessonTypes: LessonType[]; numberLabel?: string; top: number; height: number; laneIndex?: number; laneCount?: number; textColor: string; mutedColor: string;
  onOpen: () => void; onMove: (newTime: string) => void; onStudentPress: (lesson: Lesson) => void; onDragStateChange: (active: boolean) => void;
};

function DraggableLessonCard({ lesson, lessonTypes, numberLabel, top, height, laneIndex = 0, laneCount = 1, textColor, mutedColor, onOpen, onMove, onStudentPress, onDragStateChange }: LessonCardProps) {
  const [dragY, setDragY] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const pan = useMemo(() => Gesture.Pan()
    .enabled(true)
    .maxPointers(1)
    .activateAfterLongPress(650)
    .runOnJS(true)
    .onStart(() => {
      setDragActive(true);
      onDragStateChange(true);
    })
    .onUpdate(event => {
      setDragY(event.translationY);
    })
    .onEnd(event => {
      const delta = Math.round((event.translationY / HOUR_HEIGHT * 60) / 15) * 15;
      if (delta !== 0) {
        const next = minutesOf(lesson.time) + delta;
        if (next >= 0 && next + lesson.duration <= 24 * 60) {
          onMove(`${pad(Math.floor(next / 60))}:${pad(next % 60)}`);
        }
      }
    })
    .onFinalize(() => {
      setDragActive(false);
      setDragY(0);
      onDragStateChange(false);
    }), [lesson.time, onMove, onDragStateChange]);

  const completed = lesson.status === 'completed';
  const paid = lesson.paymentReceived === true;
  const statusColor = lesson.status === 'cancelled' ? mutedColor : lesson.status === 'no_show' ? '#B42318' : lesson.status === 'needs_confirmation' ? '#D97706' : completed ? (paid ? '#16A36A' : '#B42318') : (paid ? '#2563EB' : '#D97706');
  const statusLabel = completed ? (paid ? 'Проведено й оплачено' : 'Проведено без оплати') : lesson.status === 'cancelled' ? 'Скасовано' : lesson.status === 'no_show' ? 'Не відбулося' : lesson.status === 'needs_confirmation' ? 'Потребує підтвердження' : (paid ? 'Заплановано й оплачено' : 'Заплановано без оплати');

  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        style={[styles.lessonCard,{top:top+dragY,left:laneCount > 1 ? `${20 + laneIndex * (76 / laneCount)}%` : 82,right:laneCount > 1 ? `${4 + (laneCount-laneIndex-1) * (76 / laneCount)}%` : 12,height,borderLeftColor:lesson.color,backgroundColor:lesson.color+'14',opacity:dragActive?0.82:1,elevation:dragActive?8:1,zIndex:dragActive?5:1}]}
      >
        <View style={{flex:1,flexDirection:'row',alignItems:'stretch',minWidth:0}}>
          <Pressable style={{flex:1,minWidth:0}} onPress={onOpen}>
            <Text style={[styles.lessonTime,{color:lesson.color}]}>{lesson.time} · {lesson.duration} хв</Text>
            <Text style={[styles.lessonStudent,{color:textColor}]} numberOfLines={2}>{lesson.student}</Text>
            {height>60 ? <Text style={[styles.lessonType,{color:numberLabel?lesson.color:mutedColor,fontWeight:numberLabel?'900':'400'}]} numberOfLines={1}>{numberLabel ? `${numberLabel} · ${getLessonTypeLabel(lesson, lessonTypes)}` : getLessonTypeLabel(lesson, lessonTypes)}</Text> : numberLabel ? <Text style={[styles.lessonType,{color:lesson.color,fontWeight:'900'}]} numberOfLines={1}>{numberLabel} · {getLessonTypeLabel(lesson, lessonTypes)}</Text> : null}
            {height>60 && lesson.comment ? <Text style={[styles.lessonComment,{color:mutedColor}]} numberOfLines={1}>{lesson.comment}</Text> : null}
            {dragActive ? <Text style={[styles.lessonType,{color:lesson.color,fontWeight:'800'}]}>Переміщення · крок 15 хв</Text> : null}
          </Pressable>
          <View style={{width:laneCount > 1 ? 56 : 104,alignItems:'flex-end',justifyContent:'flex-start',gap:2}}>
            <Text style={[styles.lessonSchool,{color:mutedColor,textAlign:'right'}]} numberOfLines={1}>{lesson.school || 'Без мотошколи'}</Text>
            <View accessibilityLabel={statusLabel} style={{width:10,height:10,borderRadius:2,backgroundColor:statusColor,borderWidth:1,borderColor:'rgba(0,0,0,0.16)'}} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Картка учня: ${lesson.student}`}
              onPress={() => onStudentPress(lesson)}
              hitSlop={4}
              style={{borderWidth:1,borderColor:'#176B55',borderRadius:5,paddingHorizontal:8,paddingVertical:2,marginTop:1}}
            >
              <Text numberOfLines={1} style={{fontSize:12,lineHeight:15,fontWeight:'800',color:'#176B55'}}>{laneCount > 1 ? 'Учень' : 'Картка учня'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </GestureDetector>
  );
}

export default function App() {
  const systemColorScheme = useColorScheme();
  const [activeTab, setActiveTab] = useState<'home' | 'schedule' | 'students' | 'more'>(() => Platform.OS === 'web' ? 'schedule' : 'home');
  const [themeMode, setThemeMode] = useState<'system' | 'light' | 'dark'>('system');
  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemColorScheme === 'dark');
  const palette = isDark ? { page:'#101820', panel:'#18232E', border:'#2B3947', text:'#E7EEF5', muted:'#9AA9B8', subtle:'#738395', input:'#121D27', line:'#2B3947', slot:'#202D39', button:'#263442' } : { page:'#F4F6FA', panel:'#FFFFFF', border:'#E7EBF1', text:'#172438', muted:'#8A96A6', subtle:'#929EAD', input:'#FBFCFD', line:'#EDF0F4', slot:'#F5F6F8', button:'#F1F4F8' };
  const [mobileSession, setMobileSession] = useState<MobileSignInResult | null>(null);
  const [mobileAuthReady, setMobileAuthReady] = useState(Platform.OS === 'web');
  const [mobileAuthBusy, setMobileAuthBusy] = useState(false);
  const [mobileAuthError, setMobileAuthError] = useState('');
  const [serverCalendarLessons, setServerCalendarLessons] = useState<InstructorCalendarLesson[]>([]);
  const [serverCalendarError, setServerCalendarError] = useState('');
  const [serverCalendarCacheReady, setServerCalendarCacheReady] = useState(false);
  const [serverCalendarCacheUserId, setServerCalendarCacheUserId] = useState<string | null>(null);
  const [serverCalendarCursor, setServerCalendarCursor] = useState<string | null>(null);
  const serverCalendarCursorRef = useRef<string | null>(null);
  const serverCalendarProposalVersionsRef = useRef<Record<string, number>>({});
  const serverCalendarLessonsRef = useRef<InstructorCalendarLesson[]>([]);
  const serverCalendarSyncRunning = useRef(false);
  const lessonTimeChangeSeenIdsRef = useRef<Record<string, Set<string>>>({});
  const serverCalendarSyncPending = useRef(false);
  const serverCalendarLastSyncAt = useRef(0);
  const [serverGoogleEventMap, setServerGoogleEventMap] = useState<Record<string, string>>({});
  const [serverGoogleQueue, setServerGoogleQueue] = useState<ServerGoogleQueueItem[]>([]);
  const [serverGoogleStorageReady, setServerGoogleStorageReady] = useState(false);
  const [serverGoogleStorageUserId, setServerGoogleStorageUserId] = useState<string | null>(null);
  const serverGoogleEventMapRef = useRef<Record<string, string>>({});
  const serverGoogleQueueRef = useRef<ServerGoogleQueueItem[]>([]);
  const serverGoogleSyncRunning = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    SecureStore.getItemAsync(MOBILE_SESSION_KEY).then(saved => {
      if (!active || !saved) return;
      try {
        const session = JSON.parse(saved) as MobileSignInResult;
        if (session.accessToken && Date.parse(session.expiresAt) > Date.now()) {
          setMobileSession(session);
        } else {
          void SecureStore.deleteItemAsync(MOBILE_SESSION_KEY);
        }
      } catch {
        void SecureStore.deleteItemAsync(MOBILE_SESSION_KEY);
      }
    }).catch(() => {
      if (active) setMobileAuthError('Не вдалося прочитати збережену сесію.');
    }).finally(() => {
      if (active) setMobileAuthReady(true);
    });
    return () => { active = false; };
  }, []);

  const signInMobile = async () => {
    setMobileAuthBusy(true);
    setMobileAuthError('');
    try {
      let googleAccessToken = await authorizeGoogleIdentity();
      let session: MobileSignInResult;
      try {
        session = await signInWithGoogleAccessToken(googleAccessToken);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        // Google can keep returning a locally cached token after its grant was revoked.
        // Clear only that identity token and request a fresh one once.
        if (!message.includes('(HTTP 400, invalid_token)')) throw error;
        await clearGoogleIdentityToken(googleAccessToken);
        googleAccessToken = await authorizeGoogleIdentity();
        session = await signInWithGoogleAccessToken(googleAccessToken);
      }
      await SecureStore.setItemAsync(MOBILE_SESSION_KEY, JSON.stringify(session));
      setMobileSession(session);
    } catch (error) {
      setMobileAuthError(error instanceof Error ? error.message : 'Не вдалося увійти.');
    } finally {
      setMobileAuthBusy(false);
    }
  };

  const signOutMobile = async () => {
    await SecureStore.deleteItemAsync(MOBILE_SESSION_KEY);
    setMobileSession(null);
    setSchools(previous => previous.filter(item => !isOrganizationSchool(item)));
    setMobileAuthError('');
  };

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [workloadCalendarVisible, setWorkloadCalendarVisible] = useState(false);
  const [workloadMonth, setWorkloadMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [paymentHistoryVisible, setPaymentHistoryVisible] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const swipeX = useRef(new Animated.Value(0)).current;
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [lessonDragging, setLessonDragging] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);

  const [coursePayments, setCoursePayments] = useState<Record<string, CoursePayment>>({});
  const [coursePaymentsReady, setCoursePaymentsReady] = useState(false);
  const [coursePaymentDraft, setCoursePaymentDraft] = useState('');
  const [editingCoursePaymentId, setEditingCoursePaymentId] = useState('');
  const [studentsReady, setStudentsReady] = useState(false);
  const [schools, setSchools] = useState<School[]>([]);
  const [lessonTypes, setLessonTypes] = useState<LessonType[]>([]);
  const [courseTemplates, setCourseTemplates] = useState<CourseTemplateCache[]>([]);
  const [directoriesReady, setDirectoriesReady] = useState(false);
  const [clearedSchoolCatalogs, setClearedSchoolCatalogs] = useState<string[]>([]);
  const [clearedCatalogsReady, setClearedCatalogsReady] = useState(false);
  const [catalogRefreshKey, setCatalogRefreshKey] = useState(0);
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(getDeviceUiLanguage());
  const [uiLanguageReady, setUiLanguageReady] = useState(false);
  setLocale(uiLanguage);
  useEffect(() => {
    loadUiLanguage().then(saved => {
      if (saved) setUiLanguage(saved);
      setUiLanguageReady(true);
    });
  }, []);
  useEffect(() => {
    if (uiLanguageReady) saveUiLanguage(uiLanguage);
  }, [uiLanguage, uiLanguageReady]);
  const [moreMenuVisible, setMoreMenuVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [backupVisible, setBackupVisible] = useState(false);
  const [schoolEditorVisible, setSchoolEditorVisible] = useState(false);
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newTypeName, setNewTypeName] = useState('');
  const [typeEditorVisible, setTypeEditorVisible] = useState(false);
  const [typeEditorKind, setTypeEditorKind] = useState<'single' | 'course'>('single');
  const [typeEditorLength, setTypeEditorLength] = useState('10');
  const [editingSchoolId, setEditingSchoolId] = useState('');
  const [schoolDraft, setSchoolDraft] = useState('');
  const [schoolColorDraft, setSchoolColorDraft] = useState(SCHOOL_COLORS[0]);
  const [editingTypeId, setEditingTypeId] = useState('');
  const [typeDraft, setTypeDraft] = useState('');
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
  const [phoneCountry, setPhoneCountry] = useState<PhoneCountry>(PHONE_COUNTRIES[0]);
  const [phoneCountryPickerVisible, setPhoneCountryPickerVisible] = useState(false);
  const [phoneCountrySearch, setPhoneCountrySearch] = useState('');
  const [phoneCountryTarget, setPhoneCountryTarget] = useState<'lesson' | 'student'>('lesson');
  const [modalVisible, setModalVisible] = useState(false);
  const [studentCardVisible, setStudentCardVisible] = useState(false);
  const [studentsListVisible, setStudentsListVisible] = useState(false);
  const [studentEditorVisible, setStudentEditorVisible] = useState(false);
  const [studentEditorMode, setStudentEditorMode] = useState<'create' | 'edit'>('edit');
  const [editingStudentId, setEditingStudentId] = useState('');
  const [studentNameDraft, setStudentNameDraft] = useState('');
  const [studentPhoneDraft, setStudentPhoneDraft] = useState('');
  const [studentTelegramDraft, setStudentTelegramDraft] = useState('');
  const [selectedStudentName, setSelectedStudentName] = useState('');
  const [selectedServerStudentContext, setSelectedServerStudentContext] = useState<{ organizationId: string; studentId: string; schoolName: string } | null>(null);
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [remoteEditing, setRemoteEditing] = useState<Lesson | null>(null);
  const [remoteEditDate, setRemoteEditDate] = useState('');
  const [remoteEditTime, setRemoteEditTime] = useState('');
  const [remoteEditDuration, setRemoteEditDuration] = useState('60');
  const [remoteEditBusy, setRemoteEditBusy] = useState(false);
  const [timeSuggestions, setTimeSuggestions] = useState<string[]>([]);
  const [timeConflictDetected, setTimeConflictDetected] = useState(false);
  const [organizationSlotStepsByOrganization, setOrganizationSlotStepsByOrganization] = useState<Record<string, { school: number; instructor: number }>>({});
  const [personalSlotStep, setPersonalSlotStep] = useState(0);
  const [personalSlotStepReady, setPersonalSlotStepReady] = useState(false);
  const [personalDisplayStartHour, setPersonalDisplayStartHour] = useState(7);
  const [personalDisplayEndHour, setPersonalDisplayEndHour] = useState(20);
  const [connectedSchoolSchedules, setConnectedSchoolSchedules] = useState<InstructorDirectorySchool[]>([]);
  const [personalDisplayRangeReady, setPersonalDisplayRangeReady] = useState(false);
  const [form, setForm] = useState({ time: '09:00', duration: '60', student: '', studentPhone: '', school: '', schoolId: '', type: '', price: '', rent: '', comment: '', paymentReceived: false, receivedAmount: '', paidLessons: '0' });
  const [studentSuggestionDismissed, setStudentSuggestionDismissed] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PERSONAL_SLOT_STEP_KEY).then(saved => {
      if (!active) return;
      const parsed = Number(saved);
      setPersonalSlotStep([0, 15, 30, 60].includes(parsed) ? parsed : 0);
    }).catch(() => {}).finally(() => { if (active) setPersonalSlotStepReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (personalSlotStepReady) AsyncStorage.setItem(PERSONAL_SLOT_STEP_KEY, String(personalSlotStep)).catch(() => {});
  }, [personalSlotStep, personalSlotStepReady]);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(PERSONAL_DISPLAY_RANGE_KEY).then(saved => {
      if (!active || !saved) return;
      try {
        const parsed = JSON.parse(saved) as { start?: number; end?: number };
        if (Number.isInteger(parsed.start) && parsed.start! >= 0 && parsed.start! <= 7) setPersonalDisplayStartHour(parsed.start!);
        if (Number.isInteger(parsed.end) && parsed.end! >= 20 && parsed.end! <= 24) setPersonalDisplayEndHour(parsed.end!);
      } catch { /* Keep the default 07:00–20:00 range for invalid local settings. */ }
    }).catch(() => {}).finally(() => { if (active) setPersonalDisplayRangeReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (personalDisplayRangeReady) AsyncStorage.setItem(PERSONAL_DISPLAY_RANGE_KEY, JSON.stringify({ start: personalDisplayStartHour, end: personalDisplayEndHour })).catch(() => {});
  }, [personalDisplayStartHour, personalDisplayEndHour, personalDisplayRangeReady]);
  useEffect(() => {
    let cancelled = false;
    async function loadSchoolSlotSteps() {
      if (!mobileSession) { setOrganizationSlotStepsByOrganization({}); return; }
      const organizations = mobileSession.organizations.filter(item => Boolean(item.instructorId));
      const entries = await Promise.all(organizations.map(async item => {
        try {
          const settings = await fetchLessonSlotSettings(mobileSession, item.organizationId);
          return [item.organizationId, { school: [0, 15, 30, 60].includes(settings.schoolStepMinutes) ? settings.schoolStepMinutes : 0, instructor: [0, 15, 30, 60].includes(settings.instructorStepMinutes) ? settings.instructorStepMinutes : 0 }] as const;
        } catch {
          return [item.organizationId, { school: -1, instructor: -1 }] as const;
        }
      }));
      if (!cancelled) setOrganizationSlotStepsByOrganization(Object.fromEntries(entries));
    }
    void loadSchoolSlotSteps();
    return () => { cancelled = true; };
  }, [mobileSession?.user.id]);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceRecognizing, setVoiceRecognizing] = useState(false);
  const [voiceStarting, setVoiceStarting] = useState(false);
  const [voiceFinal, setVoiceFinal] = useState(false);
  const voiceFinalReceivedRef = useRef(false);
  const voiceFailureAlertShownRef = useRef(false);
  const showVoiceFailure = () => {
    if (voiceFailureAlertShownRef.current) return;
    voiceFailureAlertShownRef.current = true;
    setVoiceStarting(false);
    setVoiceRecognizing(false);
    Alert.alert('Голосовий набір', 'Голосовий набір не працює.', [
      { text: 'Закрити' },
    ]);
  };
  useSpeechRecognitionEvent('start', () => { setVoiceStarting(false); setVoiceRecognizing(true); });
  useSpeechRecognitionEvent('end', () => {
    setVoiceStarting(false);
    setVoiceRecognizing(false);
    if (!voiceFinalReceivedRef.current) showVoiceFailure();
  });
  useSpeechRecognitionEvent('result', event => {
    const recognized = event.results?.[0]?.transcript || '';
    if (recognized) setVoiceTranscript(recognized);
    if (event.isFinal) {
      voiceFinalReceivedRef.current = true;
      setVoiceFinal(true);
    }
  });
  useSpeechRecognitionEvent('error', event => {
    if (event.error === 'aborted') return;
    showVoiceFailure();
  });
  const [pendingNotificationAction, setPendingNotificationAction] = useState<{lessonId:string; action:string} | null>(null);
  const notificationSyncRef = useRef<Promise<void>>(Promise.resolve());
  const notificationPermissionAsked = useRef(false);
  const notificationPermissionNoticeShown = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_KEY).then(saved => {
      if (active && (saved === 'light' || saved === 'dark' || saved === 'system')) setThemeMode(saved);
    }).catch(() => {});
    AsyncStorage.getItem(STORAGE_KEY).then(saved => {
      if (active && saved) { const parsed = JSON.parse(saved); if (Array.isArray(parsed)) setLessons(renumberLocalCourseLessons(parsed.map(item => ({ ...item, status: ['scheduled','completed','no_show','cancelled','needs_confirmation'].includes(item.status) ? item.status : 'scheduled' })))); }
    }).catch(() => {}).finally(() => { if (active) setStorageReady(true); });
    AsyncStorage.getItem(COURSE_PAYMENTS_KEY).then(saved => {
      if (!active || !saved) return;
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const normalized: Record<string, CoursePayment> = {};
        Object.entries(parsed).forEach(([id, value]) => {
          const item = value as Partial<CoursePayment>;
          normalized[id] = { paidLessons: Math.max(0, Math.floor(Number(item?.paidLessons) || 0)), closed: item?.closed === true };
        });
        setCoursePayments(normalized);
      }
    }).catch(() => {}).finally(() => { if (active) setCoursePaymentsReady(true); });
    AsyncStorage.getItem(STUDENTS_KEY).then(async saved => {
      if (!active) return;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setStudents(parsed.filter(item => item && typeof item.name === 'string').map(item => ({ id: String(item.id || normalizeStudentName(item.name)), name: item.name, phone: typeof item.phone === 'string' ? item.phone : '', telegram: typeof item.telegram === 'string' ? item.telegram : '' })));
      } else {
        const storedLessons = await AsyncStorage.getItem(STORAGE_KEY);
        if (!active || !storedLessons) return;
        const parsedLessons: Lesson[] = JSON.parse(storedLessons);
        const migrated = new Map<string, Student>();
        parsedLessons.forEach(lesson => {
          const name = typeof lesson.student === 'string' ? lesson.student.trim().replace(/\s+/g, ' ') : '';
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
    if (Platform.OS !== 'android') return;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    Notifications.setNotificationChannelAsync('lesson-reminders', {
      name: t('Нагадування про заняття'),
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
    }).catch(() => {});
    Notifications.setNotificationCategoryAsync('lesson_reminder', [
      { identifier: 'completed', buttonTitle: t('Проведено'), options: { opensAppToForeground: true, isDestructive: false, isAuthenticationRequired: false } },
      { identifier: 'no_show', buttonTitle: t('Не відбулося'), options: { opensAppToForeground: true, isDestructive: false, isAuthenticationRequired: false } },
      { identifier: 'later', buttonTitle: t('Вирішити пізніше'), options: { opensAppToForeground: true, isDestructive: false, isAuthenticationRequired: false } },
    ]).catch(() => {});
  }, [uiLanguage]);

  useEffect(() => {
    if (Platform.OS !== 'android' || !storageReady) return;
    let active = true;
    const reconcile = async () => {
      const raw = await AsyncStorage.getItem(LOCAL_NOTIFICATIONS_KEY);
      const scheduled: Record<string,{id:string; fingerprint:string}> = raw ? JSON.parse(raw) : {};
      const desired: Record<string,{lesson:Lesson; fingerprint:string; fireAt:Date}> = {};
      lessons.forEach(lesson => {
        if ((lesson.status || 'scheduled') !== 'scheduled') return;
        const [year,month,day] = lesson.date.split('-').map(Number);
        const [hour,minute] = lesson.time.split(':').map(Number);
        const fireAt = new Date(year, month - 1, day, hour, minute + lesson.duration, 0, 0);
        if (fireAt.getTime() <= Date.now()) return;
        const fingerprint = [lesson.date,lesson.time,lesson.duration,lesson.student,lesson.type].join('|');
        desired[lesson.id] = { lesson, fingerprint, fireAt };
      });

      for (const [lessonId, entry] of Object.entries(scheduled)) {
        if (!desired[lessonId] || desired[lessonId].fingerprint !== entry.fingerprint) {
          await Notifications.cancelScheduledNotificationAsync(entry.id).catch(() => {});
          delete scheduled[lessonId];
        }
      }

      const missing = Object.entries(desired).filter(([lessonId,item]) =>
        !scheduled[lessonId] || scheduled[lessonId].fingerprint !== item.fingerprint
      );
      if (missing.length) {
        let permission = await Notifications.getPermissionsAsync();
        if (!permission.granted && permission.status === 'undetermined' && !notificationPermissionAsked.current) {
          notificationPermissionAsked.current = true;
          permission = await Notifications.requestPermissionsAsync();
        }
        if (permission.granted) {
          for (const [lessonId,item] of missing) {
            if (!active) return;
            const id = await Notifications.scheduleNotificationAsync({
              content: {
                title: t('Час завершити заняття'),
                body: `${item.lesson.student} · ${item.lesson.type} — ${t('позначте результат')}`,
                categoryIdentifier: 'lesson_reminder',
                sound: 'default',
                data: { lessonId },
              },
              trigger: { date: item.fireAt, channelId: 'lesson-reminders' },
            });
            scheduled[lessonId] = { id, fingerprint: item.fingerprint };
          }
        } else if (!notificationPermissionNoticeShown.current) {
          notificationPermissionNoticeShown.current = true;
          localizedAlert('Нагадування вимкнені', 'Дозвольте сповіщення для Moto Instructor у налаштуваннях Android, щоб отримувати нагадування після занять.');
        }
      }
      if (active) await AsyncStorage.setItem(LOCAL_NOTIFICATIONS_KEY, JSON.stringify(scheduled));
    };
    notificationSyncRef.current = notificationSyncRef.current.then(reconcile).catch(() => {});
    return () => { active = false; };
  }, [lessons, storageReady, uiLanguage]);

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
    if (coursePaymentsReady) AsyncStorage.setItem(COURSE_PAYMENTS_KEY, JSON.stringify(coursePayments)).catch(() => {});
  }, [coursePayments, coursePaymentsReady]);

  useEffect(() => {
    if (!storageReady || !mobileAuthReady) return;
    let active = true;
    const connectedSchoolOrganizationIds = new Set((mobileSession?.organizations ?? []).filter(item => item.organizationType === 'school').map(item => item.organizationId));
    Promise.all([AsyncStorage.getItem(SCHOOLS_KEY), AsyncStorage.getItem(LESSON_TYPES_KEY), AsyncStorage.getItem(COURSE_TEMPLATES_KEY)]).then(async ([savedSchools, savedTypes, savedCourses]) => {
      if (!active) return;
      if (savedSchools) {
        const parsed = JSON.parse(savedSchools);
        if (Array.isArray(parsed)) setSchools(parsed.filter(item => item && typeof item.name === 'string' && (item.source !== 'organization' || (typeof item.organizationId === 'string' && connectedSchoolOrganizationIds.has(item.organizationId)))).map((item, index) => ({
          id: String(item.id || item.name), name: item.name, color: typeof item.color === 'string' ? item.color : COLORS[index % COLORS.length], active: item.active !== false, source: item.source === 'organization' && typeof item.organizationId === 'string' && typeof item.schoolId === 'string' && String(item.id) === item.organizationId + ':' + item.schoolId ? 'organization' : 'manual', ...(item.source === 'organization' && typeof item.organizationId === 'string' && typeof item.schoolId === 'string' && String(item.id) === item.organizationId + ':' + item.schoolId ? { organizationId: item.organizationId, schoolId: item.schoolId } : {}),
        })));
      } else {
        const storedLessons = await AsyncStorage.getItem(STORAGE_KEY);
        if (!active) return;
        const lessonsForMigration: Lesson[] = storedLessons ? JSON.parse(storedLessons) : lessons;
        const names = Array.from(new Set(lessonsForMigration.map(item => item.school).filter(name => typeof name === 'string' && name.trim() && name !== 'Без мотошколи')));
        setSchools(names.map((name, index) => ({
          id: name.trim().toLowerCase(), name, color: lessonsForMigration.find(item => item.school === name)?.color || COLORS[index % COLORS.length], active: true, source: 'manual',
        })));
      }
      if (savedTypes) {
        const parsed = JSON.parse(savedTypes);
        if (Array.isArray(parsed)) setLessonTypes(parsed.filter(item => item && typeof item.name === 'string' && (!item.organizationId || (typeof item.organizationId === 'string' && connectedSchoolOrganizationIds.has(item.organizationId)))).map(item => ({
          id: String(item.id || item.name), name: item.name, ...(Number.isInteger(item.courseLength) ? { courseLength: item.courseLength } : {}), active: item.active !== false, archived: item.archived === true, ...(typeof item.organizationId === 'string' ? { organizationId: item.organizationId, organizationName: typeof item.organizationName === 'string' ? item.organizationName : 'Мотошкола', isServer: true } : {}), ...(Array.isArray(item.schoolIds) ? { schoolIds: item.schoolIds.filter((id: unknown) => typeof id === 'string') } : {}), ...(Number.isInteger(item.defaultDurationMinutes) ? { defaultDurationMinutes: item.defaultDurationMinutes } : {}), ...(typeof item.priceAmount === 'string' ? { priceAmount: item.priceAmount } : {}), ...(typeof item.currency === 'string' ? { currency: item.currency } : {}),
        })));
      }
      if (savedCourses) {
        const parsed = JSON.parse(savedCourses);
        if (Array.isArray(parsed)) setCourseTemplates(parsed.filter(item => item && typeof item.name === 'string' && typeof item.organizationId === 'string' && connectedSchoolOrganizationIds.has(item.organizationId)).map(item => ({
          id: String(item.id), name: item.name, totalLessons: Number.isInteger(item.totalLessons) ? item.totalLessons : 0,
          lessonTypeId: typeof item.lessonTypeId === 'string' ? item.lessonTypeId : null,
          active: item.active !== false, organizationId: String(item.organizationId || ''),
          organizationName: typeof item.organizationName === 'string' ? item.organizationName : 'Мотошкола',
          schoolIds: Array.isArray(item.schoolIds) ? item.schoolIds.filter((id: unknown) => typeof id === 'string') : [],
        })));
      }
      setDirectoriesReady(true);
    }).catch(() => { if (active) setDirectoriesReady(true); });
    return () => { active = false; };
  }, [storageReady, mobileAuthReady, mobileSession?.user.id]);

  useEffect(() => {
    if (directoriesReady) {
      AsyncStorage.setItem(SCHOOLS_KEY, JSON.stringify(schools)).catch(() => {});
      AsyncStorage.setItem(LESSON_TYPES_KEY, JSON.stringify(lessonTypes)).catch(() => {});
      AsyncStorage.setItem(COURSE_TEMPLATES_KEY, JSON.stringify(courseTemplates)).catch(() => {});
    }
  }, [schools, lessonTypes, courseTemplates, directoriesReady]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(CLEARED_SCHOOL_CATALOGS_KEY).then(raw => {
      if (!active || !raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setClearedSchoolCatalogs(parsed.filter(value => typeof value === 'string'));
      } catch { /* Ignore malformed local cache marker; server assignment remains authoritative. */ }
    }).catch(() => {
      // A storage read failure must not be interpreted as an access revocation.
    }).finally(() => { if (active) setClearedCatalogsReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (clearedCatalogsReady) {
      AsyncStorage.setItem(CLEARED_SCHOOL_CATALOGS_KEY, JSON.stringify(clearedSchoolCatalogs)).catch(() => {});
    }
  }, [clearedSchoolCatalogs, clearedCatalogsReady]);

  useEffect(() => {
    if (!directoriesReady || !clearedCatalogsReady || Platform.OS === 'web') return;
    if (!mobileSession) {
      setLessonTypes(previous => previous.filter(item => !item.organizationId));
      setCourseTemplates([]);
      return;
    }
    let active = true;
    fetchRemoteLearningCatalog(mobileSession).then(remoteCatalog => {
      if (!active) return;
      const clearedSet = new Set(clearedSchoolCatalogs);
      const connectedSchoolOrganizationIds = new Set(mobileSession.organizations.filter(item => item.organizationType === 'school').map(item => item.organizationId));
      const imported: LessonType[] = remoteCatalog.lessonTypes.filter(item => connectedSchoolOrganizationIds.has(item.organizationId)).map(item => ({
        id: item.id,
        name: item.name,
        ...(item.courseLength ? { courseLength: item.courseLength } : {}),
        active: item.isActive,
        archived: !item.isActive,
        organizationId: item.organizationId,
        organizationName: item.organizationName,
        defaultDurationMinutes: item.defaultDurationMinutes,
        priceAmount: item.priceAmount,
        currency: item.currency,
        schoolIds: item.schoolIds.filter(schoolId => !clearedSet.has(item.organizationId + ':' + schoolId)),
        isServer: true,
      }));
      const importedCourses: CourseTemplateCache[] = remoteCatalog.courseTemplates.filter(item => connectedSchoolOrganizationIds.has(item.organizationId)).map(item => ({
        id: item.id,
        name: item.name,
        totalLessons: item.totalLessons,
        lessonTypeId: item.lessonTypeId,
        active: item.isActive,
        organizationId: item.organizationId,
        organizationName: item.organizationName,
        schoolIds: item.schoolIds.filter(schoolId => !clearedSet.has(item.organizationId + ':' + schoolId)),
      }));
      setLessonTypes(previous => [
        ...previous.filter(item => !item.organizationId),
        ...imported,
      ]);
      setCourseTemplates(importedCourses);
    }).catch(error => {
      console.warn('[Instructor Pro sync] learning catalog refresh failed', error instanceof Error ? error.message : 'unknown');
    });
    return () => { active = false; };
  }, [mobileSession?.user.id, directoriesReady, clearedCatalogsReady, clearedSchoolCatalogs, catalogRefreshKey, Platform.OS]);

  useEffect(() => {
    if (!mobileSession || Platform.OS === 'web') {
      setServerCalendarLessons([]);
      serverCalendarLessonsRef.current = [];
      setServerCalendarCursor(null);
      serverCalendarCursorRef.current = null;
      setServerCalendarError('');
      setServerCalendarCacheUserId(null);
      setServerCalendarCacheReady(true);
      setServerGoogleEventMap({});
      serverGoogleEventMapRef.current = {};
      setServerGoogleQueue([]);
      serverGoogleQueueRef.current = [];
      setServerGoogleStorageUserId(null);
      setServerGoogleStorageReady(true);
      return;
    }
    let active = true;
    setServerCalendarCacheReady(false);
    setServerGoogleStorageReady(false);
    const userId = mobileSession.user.id;
    const connectedSchoolOrganizationIds = new Set(mobileSession.organizations
      .filter(item => item.organizationType === 'school' && item.instructorId)
      .map(item => item.organizationId));
    const cacheKey = `${SERVER_CALENDAR_CACHE_KEY}:${userId}`;
    const cursorKey = `${SERVER_CALENDAR_CURSOR_KEY}:${userId}`;
    const mapKey = `${SERVER_GOOGLE_MAP_KEY}:${userId}`;
    const queueKey = `${SERVER_GOOGLE_QUEUE_KEY}:${userId}`;
    Promise.all([AsyncStorage.getItem(cacheKey), AsyncStorage.getItem(cursorKey), AsyncStorage.getItem(mapKey), AsyncStorage.getItem(queueKey)])
      .then(async ([cache, cursor, savedMap, savedQueue]) => {
        if (!active) return;
        let parsedLessons: InstructorCalendarLesson[] = [];
        let parsedMap: Record<string, string> = {};
        let parsedQueue: ServerGoogleQueueItem[] = [];
        let validCache = true;
        try {
          if (cache) {
            const value = JSON.parse(cache);
            if (!Array.isArray(value)) throw new Error('invalid_cache');
            parsedLessons = value.filter((item: InstructorCalendarLesson) => connectedSchoolOrganizationIds.has(item.organizationId));
            // If access filtering removed any formerly cached organization data, discard
            // the old incremental cursor so the newly connected schools receive a full pull.
            if (parsedLessons.length !== value.length) validCache = false;
          }
        } catch { validCache = false; }
        try {
          if (savedMap) {
            const value = JSON.parse(savedMap);
            if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_map');
            parsedMap = value;
          }
        } catch { parsedMap = {}; }
        try {
          if (savedQueue) {
            const value = JSON.parse(savedQueue);
            if (!Array.isArray(value)) throw new Error('invalid_queue');
            parsedQueue = value.filter((item: ServerGoogleQueueItem) => connectedSchoolOrganizationIds.has(item.organizationId));
          }
        } catch { parsedQueue = []; }
        if (!validCache) {
          parsedLessons = [];
          await Promise.all([AsyncStorage.removeItem(cacheKey), AsyncStorage.removeItem(cursorKey)]);
        }
        if (!active) return;
        serverCalendarLessonsRef.current = parsedLessons;
        setServerCalendarLessons(parsedLessons);
        serverCalendarCursorRef.current = validCache ? (cursor || null) : null;
        setServerCalendarCursor(validCache ? (cursor || null) : null);
        setServerCalendarCacheUserId(userId);
        serverGoogleEventMapRef.current = parsedMap;
        setServerGoogleEventMap(parsedMap);
        serverGoogleQueueRef.current = parsedQueue;
        setServerGoogleQueue(parsedQueue);
        setServerGoogleStorageUserId(userId);
      })
      .catch(() => {
        if (active) {
          setServerCalendarError('Не вдалося прочитати локальний кеш календаря шкіл.');
          serverCalendarLessonsRef.current = [];
          serverCalendarCursorRef.current = null;
          serverGoogleEventMapRef.current = {};
          serverGoogleQueueRef.current = [];
          setServerCalendarLessons([]);
          setServerCalendarCursor(null);
          setServerCalendarCacheUserId(userId);
          setServerGoogleEventMap({});
          setServerGoogleQueue([]);
          setServerGoogleStorageUserId(userId);
        }
      })
      .finally(() => {
        if (active) {
          setServerCalendarCacheReady(true);
          setServerGoogleStorageReady(true);
        }
      });
    return () => { active = false; };
  }, [mobileSession?.user.id, mobileSession?.organizations.map(item => item.organizationId).join(','), Platform.OS]);

  useEffect(() => {
    if (!mobileSession || Platform.OS === 'web' || !serverCalendarCacheReady || serverCalendarCacheUserId !== mobileSession.user.id) return;
    if (serverCalendarSyncRunning.current) {
      serverCalendarSyncPending.current = true;
      return;
    }
    let active = true;
    const elapsedSinceLastSync = Date.now() - serverCalendarLastSyncAt.current;
    if (serverCalendarLastSyncAt.current > 0 && elapsedSinceLastSync < 60000) {
      const retryTimer = setTimeout(() => {
        if (active) setSyncTrigger(value => value + 1);
      }, 60000 - elapsedSinceLastSync);
      return () => { active = false; clearTimeout(retryTimer); };
    }
    serverCalendarSyncRunning.current = true;
    serverCalendarSyncPending.current = false;
    serverCalendarLastSyncAt.current = Date.now();
    const cacheKey = `${SERVER_CALENDAR_CACHE_KEY}:${mobileSession.user.id}`;
    const cursorKey = `${SERVER_CALENDAR_CURSOR_KEY}:${mobileSession.user.id}`;
    const sync = async () => {
      try {
        const changes = await fetchInstructorCalendarChanges(mobileSession, serverCalendarCursorRef.current || undefined);
        if (!active) return;
        for (const proposal of changes.proposals ?? []) {
          const seenVersion = serverCalendarProposalVersionsRef.current[proposal.id] ?? 0;
          if (proposal.version > seenVersion && proposal.status !== 'pending') {
            const messages: Record<string, { title: string; message: string }> = {
              accepted: { title: 'Перенесення погоджено', message: 'Адміністратор прийняв новий час. Календар оновлено.' },
              rejected: { title: 'Перенесення відхилено', message: 'Адміністратор відхилив пропозицію. Початковий час заняття залишається чинним.' },
              expired: { title: 'Пропозиція прострочена', message: 'Часове блокування знято. Початковий час заняття залишається чинним.' },
              withdrawn: { title: 'Пропозицію відкликано', message: 'Часове блокування знято. Початковий час заняття залишається чинним.' },
            };
            const message = messages[proposal.status];
            if (message) localizedAlert(message.title, message.message);
          }
          serverCalendarProposalVersionsRef.current[proposal.id] = proposal.version;
        }
        const next = new Map(serverCalendarLessonsRef.current.map(item => [`${item.organizationId}:${item.id}`, item]));
        changes.deletedLessonIds.forEach(item => next.delete(`${item.organizationId}:${item.id}`));
        changes.lessons.forEach(item => next.set(`${item.organizationId}:${item.id}`, item));
        const merged = Array.from(next.values());
        const pending = new Map(serverGoogleQueueRef.current.map(item => [`${item.key}:${item.operation}`, item]));
        changes.lessons.forEach(item => {
          const key = `${item.organizationId}:${item.id}`;
          const operation = item.status === 'cancelled' ? 'delete' : 'upsert';
          pending.set(`${key}:${operation}`, { key, organizationId: item.organizationId, lessonId: item.id, localLessonId: item.localLessonId || undefined, operation });
          pending.delete(`${key}:${operation === 'delete' ? 'upsert' : 'delete'}`);
        });
        changes.deletedLessonIds.forEach(item => {
          const key = `${item.organizationId}:${item.id}`;
          pending.delete(`${key}:upsert`);
          pending.set(`${key}:delete`, { key, organizationId: item.organizationId, lessonId: item.id, localLessonId: item.localLessonId || undefined, operation: 'delete' });
        });
        const nextQueue = Array.from(pending.values());
        // Persist the cache and pending Google work before advancing the server cursor.
        await AsyncStorage.setItem(cacheKey, JSON.stringify(merged));
        await AsyncStorage.setItem(`${SERVER_GOOGLE_QUEUE_KEY}:${mobileSession.user.id}`, JSON.stringify(nextQueue));
        await AsyncStorage.setItem(cursorKey, changes.serverTime);
        if (active) {
          serverCalendarLessonsRef.current = merged;
          serverCalendarCursorRef.current = changes.serverTime;
          serverGoogleQueueRef.current = nextQueue;
          setServerCalendarLessons(merged);
          setServerGoogleQueue(nextQueue);
          setServerCalendarCursor(changes.serverTime);
          setServerCalendarError('');
        }
      } catch (error) {
        if (active) setServerCalendarError(error instanceof Error ? error.message : 'Не вдалося оновити календар зі шкіл.');
      } finally {
        serverCalendarSyncRunning.current = false;
        if (serverCalendarSyncPending.current) {
          serverCalendarSyncPending.current = false;
          const remaining = Math.max(0, 60000 - (Date.now() - serverCalendarLastSyncAt.current));
          setTimeout(() => setSyncTrigger(value => value + 1), remaining);
        }
      }
    };
    void sync();
    return () => { active = false; };
  }, [mobileSession, syncTrigger, serverCalendarCacheReady, serverCalendarCacheUserId]);

  useEffect(() => {
    if (!mobileSession) { setConnectedSchoolSchedules([]); return; }
    if (!directoriesReady || !clearedCatalogsReady || Platform.OS === 'web') return;
    let active = true;
    fetchInstructorDirectory(mobileSession).then(remoteSchools => {
      if (!active) return;
      const connectedSchoolOrganizationIds = new Set(mobileSession.organizations.filter(item => item.organizationType === 'school').map(item => item.organizationId));
      const personalSchools = remoteSchools.filter(item => connectedSchoolOrganizationIds.has(item.organizationId));
      setConnectedSchoolSchedules(personalSchools);
      const activeSchoolIds = new Set(personalSchools
        .filter(item => typeof item.organizationId === 'string' && typeof item.schoolId === 'string')
        .map(item => item.organizationId + ':' + item.schoolId));
      setSchools(previous => {
        const previousById = new Map(previous.filter(isOrganizationSchool).map(item => [item.id, item]));
        const manualSchools = previous.filter(item => !isOrganizationSchool(item));
        const importedSchools: School[] = personalSchools
          .filter(item => typeof item.organizationId === 'string' && item.organizationId.length > 0 &&
            typeof item.schoolId === 'string' && item.schoolId.length > 0 &&
            item.id === item.organizationId + ':' + item.schoolId)
          .map(item => {
            const id = item.organizationId + ':' + item.schoolId;
            const existing = previousById.get(id);
            return {
              id,
              schoolId: item.schoolId,
              organizationId: item.organizationId,
              name: item.name,
              color: item.color,
              active: existing?.active ?? true,
              source: 'organization' as const,
            };
          });
        return [...manualSchools, ...importedSchools];
      });
      // A successful directory response is authoritative. Keep manual-clear markers
      // only while the instructor still has the corresponding school assignment. When
      // access is revoked, its marker is dropped so a later re-assignment can rehydrate.
      setClearedSchoolCatalogs(previous => {
        return previous.filter(key => activeSchoolIds.has(key));
      });
      // Remove revoked school availability from the local catalog cache, but retain the
      // shared catalog record and every lesson/course-history snapshot.
      setLessonTypes(previous => previous.map(type => {
        if (!type.organizationId || !Array.isArray(type.schoolIds)) return type;
        return {
          ...type,
          schoolIds: type.schoolIds.filter(schoolId => activeSchoolIds.has(type.organizationId + ':' + schoolId)),
        };
      }));
      setCourseTemplates(previous => previous.map(item => ({
        ...item,
        schoolIds: item.schoolIds.filter(schoolId => activeSchoolIds.has(item.organizationId + ':' + schoolId)),
      })));
    }).catch(error => {
      console.warn('[Instructor Pro directory] refresh failed', error instanceof Error ? error.message : 'Unknown error');
    });
    return () => { active = false; };
  }, [mobileSession, directoriesReady]);

  useEffect(() => {
    if (!storageReady || !directoriesReady) return;
    setLessons(prev => renumberLocalCourseLessons(migrateLegacyCourseCycles(prev, lessonTypes)));
  }, [storageReady, directoriesReady, lessonTypes]);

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
    if (!mobileSession || Platform.OS === 'web') {
      lessonTimeChangeSeenIdsRef.current = {};
      return;
    }
    let active = true;
    let running = false;

    const syncTimeChangeNotifications = async () => {
      if (!active || AppState.currentState !== 'active' || running) return;
      running = true;
      try {
        const organizations = mobileSession.organizations.filter(item => item.organizationId);
        for (const organization of organizations) {
          if (!active) return;
          const organizationId = organization.organizationId;
          const result = await fetchLessonTimeChangeNotifications(mobileSession, organizationId);
          if (!active) return;
          const notifications = result.notifications || [];
          const seen = lessonTimeChangeSeenIdsRef.current[organizationId];
          const fresh = seen
            ? notifications.filter(item => !seen.has(item.id))
            : [];
          lessonTimeChangeSeenIdsRef.current[organizationId] = new Set(notifications.map(item => item.id));

          // The first response establishes a baseline. Existing unread records are still
          // surfaced in-app, but only records arriving after that baseline get a sound.
          const unread = notifications.filter(item => !item.readAt);
          const toShow = seen ? fresh.filter(item => !item.readAt) : unread;
          if (!toShow.length) continue;

          const formatTime = (value: string) => new Date(value).toLocaleString('uk-UA', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
          });
          const lines = toShow.slice(0, 5).map(item =>
            `${item.studentName}: ${formatTime(item.previousStartsAt)} → ${formatTime(item.newStartsAt)}`
          );
          const summary = lines.join('\n') + (toShow.length > 5 ? `\n+ ще ${toShow.length - 5}` : '');

          if (seen) {
            let permission = await Notifications.getPermissionsAsync();
            if (!permission.granted && permission.status === 'undetermined') {
              permission = await Notifications.requestPermissionsAsync();
            }
            if (permission.granted) {
              await Notifications.scheduleNotificationAsync({
                content: {
                  title: t('Змінився час заняття'),
                  body: toShow.length === 1
                    ? `${toShow[0].studentName}: ${formatTime(toShow[0].newStartsAt)}`
                    : `Новий час для занять: ${toShow.length}`,
                  sound: 'default',
                  data: { organizationId, notificationIds: toShow.map(item => item.id) },
                },
                trigger: null,
              }).catch(() => {});
            }
          }

          Alert.alert(
            t('Зміни в розкладі'),
            summary,
            [
              {
                text: t('Позначити прочитаними'),
                onPress: () => {
                  void markLessonTimeChangeNotificationsRead(
                    mobileSession,
                    organizationId,
                    toShow.map(item => item.id),
                  ).catch(error => console.warn('[Instructor Pro notifications] mark read failed', error instanceof Error ? error.message : 'unknown'));
                },
              },
              { text: t('Пізніше'), style: 'cancel' },
            ],
          );
        }
      } catch (error) {
        console.warn('[Instructor Pro notifications] refresh failed', error instanceof Error ? error.message : 'unknown');
      } finally {
        running = false;
      }
    };

    void syncTimeChangeNotifications();
    const interval = setInterval(() => { void syncTimeChangeNotifications(); }, 30000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void syncTimeChangeNotifications();
    });
    return () => {
      active = false;
      clearInterval(interval);
      subscription.remove();
    };
  }, [mobileSession?.user.id, mobileSession?.organizations.map(item => item.organizationId).join(','), uiLanguage]);

  useEffect(() => {
    if (Platform.OS === 'web' || (!syncQueue.length && !serverGoogleQueue.length) || googleState !== 'connected' || !selectedCalendarId) return;
    const retry = setInterval(() => setSyncTrigger(value => value + 1), 60000);
    return () => clearInterval(retry);
  }, [syncQueue.length, serverGoogleQueue.length, googleState, selectedCalendarId]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setGoogleState('disconnected');
      return;
    }
    let active = true;
    const restoreConnection = async () => {
      const connected = await AsyncStorage.getItem(GOOGLE_CONNECTED_KEY);
      if (!active) return;
      if (connected !== 'true') {
        setGoogleState('disconnected');
        return;
      }
      try {
        const token = await authorizeGoogleCalendar();
        const email = await getGoogleAccountEmail(token).catch(() => '');
        const [calendarId, calendarSummary] = await Promise.all([
          AsyncStorage.getItem(GOOGLE_CALENDAR_ID_KEY),
          AsyncStorage.getItem(GOOGLE_CALENDAR_SUMMARY_KEY),
        ]);
        if (!active) return;
        setGoogleEmail(email);
        setSelectedCalendarId(calendarId || '');
        setSelectedCalendarSummary(calendarSummary || '');
        setGoogleState('connected');
      } catch {
        if (!active) return;
        await AsyncStorage.removeItem(GOOGLE_CONNECTED_KEY);
        setGoogleState('disconnected');
        setGoogleEmail('');
        setGoogleMessage('Потрібно повторно підключити Google Calendar');
      }
    };
    void restoreConnection().catch(() => {
      if (active) setGoogleState('disconnected');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || googleState !== 'connected') return;
    let active = true;
    const loadCalendars = async () => {
      setCalendarLoading(true);
      try {
        const token = await authorizeGoogleCalendar();
        const calendars = await listWritableGoogleCalendars(token);
        if (!active) return;
        setGoogleCalendars(calendars.map(item => ({
          id: item.id,
          summary: item.summary,
          primary: item.primary,
          writable: true,
          timeZone: item.timeZone,
        })));
        const hasSavedCalendar = Boolean(selectedCalendarId && calendars.some(item => item.id === selectedCalendarId));
        if (!hasSavedCalendar) setCalendarModalVisible(true);
        if (selectedCalendarId && !hasSavedCalendar) {
          setSelectedCalendarId('');
          setSelectedCalendarSummary('');
          await Promise.all([
            AsyncStorage.removeItem(GOOGLE_CALENDAR_ID_KEY),
            AsyncStorage.removeItem(GOOGLE_CALENDAR_SUMMARY_KEY),
          ]);
        }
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
    if (Platform.OS === 'web' || googleState !== 'connected' || !selectedCalendarId ||
        !mobileSession || !serverCalendarCacheReady || !serverGoogleStorageReady ||
        serverGoogleStorageUserId !== mobileSession.user.id || serverGoogleSyncRunning.current ||
        serverGoogleQueue.length === 0) return;
    let active = true;
    serverGoogleSyncRunning.current = true;
    const userId = mobileSession.user.id;
    const queueKey = `${SERVER_GOOGLE_QUEUE_KEY}:${userId}`;
    const mapKey = `${SERVER_GOOGLE_MAP_KEY}:${userId}`;
    const flushRemoteQueue = async () => {
      try {
        const token = await authorizeGoogleCalendar();
        const remoteOneOffNumbers = getChronologicalOneOffLessonNumbers(serverCalendarLessons.map(remote => ({
          id: `server:${remote.organizationId}:${remote.id}`,
          date: remote.startsAt.slice(0, 10),
          time: remote.startsAt.slice(11, 16),
          student: remote.studentName,
          status: remote.status,
          isServer: true,
          organizationId: remote.organizationId,
          isCourse: Boolean(remote.studentCourseId),
          isTrial: remote.lessonTypeId === 'trial' || remote.lessonTypeName === 'Пробне заняття',
        })));
        let pendingLocalQueue = [...syncQueue];
        for (const item of [...serverGoogleQueueRef.current]) {
          if (!active || mobileSession.user.id !== userId) break;
          let eventMap = { ...serverGoogleEventMapRef.current };
          let nextQueue = [...serverGoogleQueueRef.current];
          const remote = serverCalendarLessonsRef.current.find(lesson =>
            lesson.organizationId === item.organizationId && lesson.id === item.lessonId
          );
          if (item.localLessonId) {
            const localId = item.localLessonId;
            if (item.operation === 'delete' || !remote || remote.status === 'cancelled') {
              pendingLocalQueue = [...pendingLocalQueue.filter(entry => entry.lessonId !== localId), {
                lessonId: localId, operation: 'delete', ...(googleEventIds[localId] ? { eventId: googleEventIds[localId] } : {}),
              }];
              await AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(pendingLocalQueue));
              setSyncQueue(pendingLocalQueue);
            } else {
              const start = new Date(remote.startsAt);
              const localDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
              const localTime = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
              const lesson: Lesson = {
                id: localId, date: localDate, time: localTime, duration: remote.durationMinutes,
                student: remote.studentName, studentPhone: remote.studentPhone || undefined,
                school: remote.schoolName || remote.organizationName, schoolId: remote.schoolId || undefined, schoolSource: 'organization', organizationId: remote.organizationId, color: remote.schoolColor || DEFAULT_LESSON_COLOR,
                type: remote.lessonTypeName, typeId: remote.lessonTypeId || undefined,
                price: remote.priceAmount || '', rent: remote.rentAmount || '', comment: remote.notes || '',
                status: (['scheduled','completed','no_show','cancelled','needs_confirmation'].includes(remote.status) ? remote.status : 'scheduled') as LessonStatus,
                courseLessonNumber: remote.lessonNumber || undefined, courseLengthSnapshot: remote.courseTotal || undefined,
                isServer: false,
              };
              pendingLocalQueue = [...pendingLocalQueue.filter(entry => entry.lessonId !== localId), {
                lessonId: localId, operation: 'upsert', lesson, ...(googleEventIds[localId] ? { eventId: googleEventIds[localId] } : {}),
              }];
              await AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(pendingLocalQueue));
              setSyncQueue(pendingLocalQueue);
            }
          } else {
          const shouldDelete = item.operation === 'delete' || !remote || remote.status === 'cancelled';
          if (shouldDelete) {
            const eventId = eventMap[item.key];
            if (eventId) {
              await deleteRemoteGoogleCalendarEvent(token, selectedCalendarId, eventId, {
                remoteKey: item.key, organizationId: item.organizationId, lessonId: item.lessonId,
              });
              delete eventMap[item.key];
              await AsyncStorage.setItem(mapKey, JSON.stringify(eventMap));
              serverGoogleEventMapRef.current = eventMap;
              if (active) setServerGoogleEventMap(eventMap);
            }
          } else if (remote) {
            const start = new Date(remote.startsAt);
            const end = new Date(remote.endsAt);
            if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
              throw new Error('Некоректний час серверного заняття для Google Calendar.');
            }
            const remoteKey = `server:${remote.organizationId}:${remote.id}`;
            const numberLabel = remote.lessonNumber && remote.courseTotal
              ? `${remote.lessonNumber}/${remote.courseTotal}`
              : remoteOneOffNumbers[remoteKey] ? `+${remoteOneOffNumbers[remoteKey]}` : '';
            const numberSuffix = numberLabel ? ` · ${numberLabel}` : '';
            const school = remote.schoolName || remote.organizationName;
            const summary = [remote.studentName, remote.lessonTypeName + numberSuffix, school].filter(Boolean).join(' · ');
            const description = [
              `Учень: ${remote.studentName}`,
              `Тип: ${remote.lessonTypeName}`,
              `Статус: ${remote.status}`,
              school ? `Мотошкола: ${school}` : '',
              remote.courseName ? `Курс: ${remote.courseName}` : '',
              remote.notes ? `Примітка: ${remote.notes}` : '',
            ].filter(Boolean).join('\n');
            const eventId = await upsertRemoteGoogleCalendarEvent(token, selectedCalendarId, {
              remoteKey: item.key, organizationId: item.organizationId, lessonId: item.lessonId,
            }, {
              summary, description,
              start: { dateTime: start.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
              end: { dateTime: end.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
            }, eventMap[item.key]);
            eventMap[item.key] = eventId;
            await AsyncStorage.setItem(mapKey, JSON.stringify(eventMap));
            serverGoogleEventMapRef.current = eventMap;
            if (active) setServerGoogleEventMap(eventMap);
          }
          }
          nextQueue = nextQueue.filter(entry => !(entry.key === item.key && entry.operation === item.operation));
          await AsyncStorage.setItem(queueKey, JSON.stringify(nextQueue));
          serverGoogleQueueRef.current = nextQueue;
          if (active) setServerGoogleQueue(nextQueue);
        }
        if (active && serverGoogleQueueRef.current.length === 0) setGoogleMessage('');
      } catch (error) {
        if (active) setGoogleMessage(error instanceof Error
          ? `Google Calendar: ${error.message}. Синхронізацію буде повторено.`
          : 'Не вдалося синхронізувати серверні заняття з Google Calendar. Спробу буде повторено.');
      } finally {
        serverGoogleSyncRunning.current = false;
      }
    };
    void flushRemoteQueue();
    return () => { active = false; };
  }, [googleState, selectedCalendarId, mobileSession, serverCalendarCacheReady, serverGoogleStorageReady,
    serverGoogleStorageUserId, serverGoogleQueue, serverCalendarLessons, googleEventIds, syncQueue, syncTrigger]);

  useEffect(() => {
    if (Platform.OS === 'web' || googleState !== 'connected' || !selectedCalendarId || !storageReady || !syncQueueReady || syncRunning.current || syncQueue.length === 0) return;
    let active = true;
    syncRunning.current = true;
    const flushQueue = async () => {
      try {
        const token = await authorizeGoogleCalendar();
        for (const item of syncQueue) {
          if (!active) break;
          if (item.operation === 'delete') {
            const eventId = item.eventId || googleEventIds[item.lessonId] || stableGoogleEventId(item.lessonId);
            await deleteOwnedGoogleCalendarEvent(token, selectedCalendarId, eventId, item.lessonId);
            setGoogleEventIds(current => {
              const next = { ...current };
              delete next[item.lessonId];
              return next;
            });
          } else {
            if (!item.lesson) continue;
            const lesson = item.lesson;
            const start = new Date(localDateTimeIso(lesson.date, lesson.time));
            const end = new Date(start.getTime() + lesson.duration * 60000);
            const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
            const event = {
              summary: [numberedLessons[lesson.id], getLessonTypeLabel(lesson, lessonTypes), lesson.student, lesson.school.trim()].filter(Boolean).join(' · '),
              description: lesson.school.slice(0, 2000),
              start: { dateTime: start.toISOString(), timeZone },
              end: { dateTime: end.toISOString(), timeZone },
            };
            const knownEventId = item.eventId || googleEventIds[item.lessonId];
            const eventId = await upsertGoogleCalendarEvent(token, selectedCalendarId, item.lessonId, event, knownEventId);
            setGoogleEventIds(current => ({ ...current, [item.lessonId]: eventId }));
          }
          setSyncQueue(current => current.filter(entry =>
            !(entry.lessonId === item.lessonId && entry.operation === item.operation &&
              (item.operation !== 'delete' || entry.eventId === item.eventId))
          ));
        }
      } catch (error) {
        const status = (error as Error & { status?: number }).status;
        if (active) {
          if (status === 401) setGoogleMessage('Google відхилив запит. Повторно підключіть календар.');
          else setGoogleMessage('Не вдалося синхронізувати заняття. Зміни залишилися в черзі й будуть повторені.');
        }
      } finally {
        if (active) syncRunning.current = false;
      }
    };
    void flushQueue();
    return () => { active = false; syncRunning.current = false; };
  }, [googleState, selectedCalendarId, storageReady, syncQueueReady, syncQueue, googleEventIds, syncTrigger, lessonTypes]);


  const chooseGoogleCalendar = async (calendarId: string) => {
    setGoogleBusy(true);
    try {
      const calendar = googleCalendars.find(item => item.id === calendarId);
      if (!calendar) throw new Error('google_calendar_not_found');
      await Promise.all([
        AsyncStorage.setItem(GOOGLE_CALENDAR_ID_KEY, calendar.id),
        AsyncStorage.setItem(GOOGLE_CALENDAR_SUMMARY_KEY, calendar.summary),
      ]);
      setSelectedCalendarId(calendar.id);
      setSelectedCalendarSummary(calendar.summary);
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
      const token = await authorizeGoogleCalendar();
      const email = await getGoogleAccountEmail(token);
      await AsyncStorage.setItem(GOOGLE_CONNECTED_KEY, 'true');
      setGoogleEmail(email);
      setGoogleState('connected');
      setCalendarReloadKey(value => value + 1);
      setGoogleMessage('Google Calendar успішно підключено');
    } catch (error) {
      setGoogleMessage(error instanceof Error && error.message.toLowerCase().includes('cancelled')
        ? 'Підключення Google Calendar скасовано.'
        : 'Не вдалося підключити Google Calendar. Перевірте інтернет і повторіть.');
      setGoogleState('disconnected');
    } finally {
      setGoogleBusy(false);
    }
  };

  const disconnectGoogleCalendar = async () => {
    setGoogleBusy(true);
    try {
      // Disconnect this app's calendar integration locally. Do not revoke the
      // Google OAuth grant: the same Google account may also authenticate the
      // Instructor Pro account, and revocation can invalidate that sign-in.
      // Keep pending sync queues intact so they can resume after reconnecting.
      await Promise.all([
        AsyncStorage.removeItem(GOOGLE_CONNECTED_KEY),
        AsyncStorage.removeItem(GOOGLE_CALENDAR_ID_KEY),
        AsyncStorage.removeItem(GOOGLE_CALENDAR_SUMMARY_KEY),
      ]);
      setGoogleState('disconnected');
      setGoogleEmail('');
      setGoogleCalendars([]);
      setSelectedCalendarId('');
      setSelectedCalendarSummary('');
      setGoogleMessage('Google Calendar відключено');
    } catch {
      setGoogleMessage('Не вдалося відключити Google Calendar. Спробуйте ще раз.');
    } finally { setGoogleBusy(false); }
  };

    const studentSuggestions = useMemo(() => {
    const query = normalizeStudentName(form.student);
    if (!query || studentSuggestionDismissed) return [];
    return students.filter(student => normalizeStudentName(student.name).includes(query)).slice(0, 5);
  }, [form.student, students, studentSuggestionDismissed]);
  const serverCalendarAsLessons = useMemo<Lesson[]>(() => serverCalendarLessons.map(remote => {
    const start = new Date(remote.startsAt);
    const date = `${start.getFullYear()}-${pad(start.getMonth()+1)}-${pad(start.getDate())}`;
    const time = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
    const status: LessonStatus = ['scheduled','completed','no_show','cancelled','needs_confirmation'].includes(remote.status) ? remote.status as LessonStatus : 'scheduled';
    return {
      id: `server:${remote.organizationId}:${remote.id}`, serverLessonId: remote.id, organizationId: remote.organizationId, isServer: true,
      date, time, duration: remote.durationMinutes, student: remote.studentName, studentPhone: remote.studentPhone || undefined, serverStudentId: remote.studentId,
      school: remote.schoolName || remote.organizationName,
      schoolId: remote.schoolId || undefined,
      schoolSource: remote.schoolId ? "organization" : undefined,
      organizationId: remote.organizationId,
      color: remote.schoolColor || DEFAULT_LESSON_COLOR,
      type: remote.lessonTypeName, typeId: remote.lessonTypeId || undefined, price: remote.priceAmount || '', rent: remote.rentAmount || '', comment: remote.notes || '',
      status, paymentReceived: remote.paymentReceived === true, courseCycleId: remote.studentCourseId || undefined, courseLessonNumber: remote.lessonNumber || undefined, courseLengthSnapshot: remote.studentCourseTotal || remote.courseTotal || undefined,
      courseNameSnapshot: remote.studentCourseName || remote.courseName || undefined,
      serverCourseTotal: remote.studentCourseTotal ?? remote.courseTotal ?? undefined,
      serverCourseCompleted: remote.studentCourseCompleted ?? undefined,
      serverCoursePaid: remote.studentCoursePaid ?? undefined,
      serverCourseClosed: remote.studentCourseClosed ?? undefined,
      serverCourseStatus: remote.studentCourseStatus ?? undefined,
    };
  }), [serverCalendarLessons, schools]);
  // A server lesson can represent a local Android lesson imported earlier.
  // Hide that local copy once the server confirms the mapping, so the calendar
  // renders one canonical server-backed card instead of two overlapping cards.
  const syncedLocalLessonIds = useMemo(() => new Set(
    serverCalendarLessons
      .map(item => item.localLessonId)
      .filter((id): id is string => typeof id === 'string' && id.length > 0)
  ), [serverCalendarLessons]);
  const calendarLessons = useMemo(
    () => [...lessons.filter(item => !syncedLocalLessonIds.has(item.id)), ...serverCalendarAsLessons],
    [lessons, serverCalendarAsLessons, syncedLocalLessonIds]
  );
  const dayLessons = useMemo(() => calendarLessons.filter(x => x.date === dateKey(selectedDate)).sort((a,b) => a.time.localeCompare(b.time)), [calendarLessons, selectedDate]);
  // Preserve the configured display range and expand it automatically for any lesson outside it.
  const schoolScheduleBounds = getSchoolScheduleBounds(connectedSchoolSchedules.map(item => item.weeklySchedule).filter((schedule): schedule is NonNullable<InstructorDirectorySchool['weeklySchedule']> => schedule !== null));
  const timelineStartHour = Math.max(0, Math.min(personalDisplayStartHour, schoolScheduleBounds.startHour, ...dayLessons.map(item => Math.floor(minutesOf(item.time) / 60))));
  const timelineEndHour = Math.min(24, Math.max(personalDisplayEndHour, schoolScheduleBounds.endHour, ...dayLessons.map(item => Math.ceil((minutesOf(item.time) + item.duration) / 60))));
  const dayLessonLanes = useMemo(() => {
    const ordered = dayLessons.slice().sort((a,b) => minutesOf(a.time)-minutesOf(b.time) || a.id.localeCompare(b.id));
    const result: Record<string,{ lane:number; count:number }> = {};
    let group: Lesson[] = [];
    let groupEnd = -1;
    const flush = () => {
      if (!group.length) return;
      const laneEnds: number[] = [];
      const assigned = group.map(item => {
        const start = minutesOf(item.time);
        const end = start + item.duration;
        let lane = laneEnds.findIndex(value => value <= start);
        if (lane < 0) lane = laneEnds.length;
        laneEnds[lane] = end;
        return { id:item.id, lane };
      });
      assigned.forEach(item => { result[item.id] = { lane:item.lane, count:laneEnds.length }; });
      group = []; groupEnd = -1;
    };
    ordered.forEach(item => {
      const start = minutesOf(item.time);
      const end = start + item.duration;
      if (group.length && start >= groupEnd) flush();
      group.push(item); groupEnd = Math.max(groupEnd,end);
    });
    flush();
    return result;
  }, [dayLessons]);
  const numberedLessons = useMemo(() => {
    const labels: Record<string,string> = {};
    const oneOffNumbers = getChronologicalOneOffLessonNumbers(calendarLessons.map(item => ({
      id: item.id, date: item.date, time: item.time, student: item.student, status: item.status,
      isServer: item.isServer, organizationId: item.organizationId,
      isCourse: Boolean(item.courseLengthSnapshot || getLessonTypeForLesson(item, lessonTypes)?.courseLength),
      isTrial: getLessonTypeForLesson(item, lessonTypes)?.id === 'trial' || item.type === 'Пробне заняття',
    })));
    const eligible = calendarLessons.filter(x => !['cancelled','no_show'].includes(x.status || 'scheduled'));
    const studentsMap = new Map<string,Lesson[]>();
    eligible.forEach(x => { const key=x.isServer ? `server:${x.organizationId}:${normalizeStudentName(x.student)}` : normalizeStudentName(x.student); if(!studentsMap.has(key)) studentsMap.set(key,[]); studentsMap.get(key)!.push(x); });
    studentsMap.forEach(items => {
      items.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id));
      const courseGroups=new Map<string,Lesson[]>();
      items.forEach(item=>{
        const isTrial = getLessonTypeForLesson(item,lessonTypes)?.id==='trial' || item.type==='Пробне заняття';
        if (item.isServer) {
          if (item.courseLessonNumber && item.courseLengthSnapshot) labels[item.id]=`${item.courseLessonNumber}/${item.courseLengthSnapshot}`;
          else if (isTrial) labels[item.id]='Пробне';
          else if (oneOffNumbers[item.id] !== undefined) labels[item.id]=`+${oneOffNumbers[item.id]}`;
          return;
        }
        const course=item.courseLengthSnapshot || getLessonTypeForLesson(item,lessonTypes)?.courseLength;
        if(isTrial){labels[item.id]='Пробне';return;}
        if(course){const key=item.courseCycleId || `legacy-single-${item.id}`; if(!courseGroups.has(key)) courseGroups.set(key,[]); courseGroups.get(key)!.push(item);}
        else if(oneOffNumbers[item.id] !== undefined) labels[item.id]=`+${oneOffNumbers[item.id]}`;
      });
      courseGroups.forEach(group=>{
        const length=group[0].courseLengthSnapshot || getLessonTypeForLesson(group[0],lessonTypes)?.courseLength || group.length;
        let progress = 0;
        group.forEach(item=>{
          progress = Math.round((progress + lessonProgressUnits(item)) * 10) / 10;
          if(progress <= length) labels[item.id]=`${formatCourseUnits(progress)}/${length}`;
        });
      });
    });
    return labels;
  },[calendarLessons,lessonTypes]);
  const selectedStudentLessons = useMemo(() => {
    const source = selectedServerStudentContext
      ? calendarLessons.filter(item => item.isServer && item.organizationId === selectedServerStudentContext.organizationId && item.serverStudentId === selectedServerStudentContext.studentId)
      : lessons.filter(item => !item.isServer && normalizeStudentName(item.student) === normalizeStudentName(selectedStudentName));
    return source.sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
  }, [calendarLessons, lessons, selectedStudentName, selectedServerStudentContext]);
  const selectedStudentOneOffLessons = useMemo(() => selectedStudentLessons
    .filter(item => selectedServerStudentContext
      ? !item.courseCycleId && !item.courseLengthSnapshot && item.type !== 'Пробне заняття'
      : !getLessonTypeForLesson(item, lessonTypes)?.courseLength
        && getLessonTypeForLesson(item, lessonTypes)?.id !== 'trial'
        && item.type !== 'Пробне заняття')
    .filter(item => !['cancelled', 'no_show'].includes(item.status || 'scheduled')),
  [selectedStudentLessons, lessonTypes, selectedServerStudentContext]);
  const studentCourses = useMemo(() => {
    if (selectedServerStudentContext) {
      const groups = new Map<string, Lesson[]>();
      selectedStudentLessons.filter(item => item.courseCycleId).forEach(item => {
        const key = item.courseCycleId!;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(item);
      });
      return Array.from(groups.entries()).map(([id, group]) => {
        const first = group[0];
        const validLessons = group.filter(item => !['cancelled', 'no_show'].includes(item.status || 'scheduled'));
        const length = first.serverCourseTotal || first.courseLengthSnapshot || group.length;
        const completed = first.serverCourseCompleted ?? validLessons.filter(item => item.status === 'completed').length;
        const paidLessons = Math.min(length, Math.max(0, first.serverCoursePaid ?? 0));
        const closed = first.serverCourseClosed === true || ['completed', 'cancelled'].includes(first.serverCourseStatus || '');
        const rawCourseName = first.courseNameSnapshot || first.type;
        const courseName = /\d\s*$/.test(rawCourseName) ? rawCourseName : `${rawCourseName} ${length}`;
        return {
          id, type: courseName, length, completed,
          planned: new Set(validLessons.map(item => item.courseLessonNumber || item.id)).size,
          paidLessons, closed, active: !closed,
          lessons: group, validLessons, isServer: true,
        };
      });
    }
    return getCourseCycles(lessons, lessonTypes, selectedStudentName).map(course => ({
      ...course,
      paidLessons: Math.min(course.length, Math.max(0, coursePayments[course.id]?.paidLessons ?? 0)),
      // Reaching the package limit does not close a local course; only the instructor can close it.
      closed: coursePayments[course.id]?.closed === true,
      active: coursePayments[course.id]?.closed !== true,
      isServer: false,
    }));
  }, [lessons, lessonTypes, selectedStudentName, coursePayments, selectedServerStudentContext, selectedStudentLessons]);
  const selectedStudent = selectedServerStudentContext ? undefined : students.find(item => normalizeStudentName(item.name) === normalizeStudentName(selectedStudentName));
  const selectedStudentPhone = selectedStudent?.phone || [...selectedStudentLessons].reverse().find(item => item.studentPhone)?.studentPhone || '';
  const selectedStudentTelegram = selectedStudent?.telegram || '';
  const selectedStudentSchool = selectedServerStudentContext?.schoolName || '';
  const startingNewCourse = useMemo(() => {
    const type = lessonTypes.find(item => item.name === form.type);
    if (!type?.courseLength || !form.student.trim() || editing?.courseCycleId) return false;
    const cycles = getCourseCycles(lessons.filter(item => item.id !== editing?.id), lessonTypes, form.student);
    return !cycles.some(cycle => cycle.active && coursePayments[cycle.id]?.closed !== true);
  }, [form.type, form.student, lessons, lessonTypes, coursePayments, editing, startingNewCourse]);
  const pendingCoursePaymentWarning = useMemo(() => {
    const type = lessonTypes.find(item => item.name === form.type);
    if (!type?.courseLength || !form.student.trim() || editing?.courseCycleId || startingNewCourse) return '';
    const cycles = getCourseCycles(lessons.filter(item => item.id !== editing?.id), lessonTypes, form.student);
    const active = cycles.find(item => item.active && coursePayments[item.id]?.closed !== true);
    const paid = active ? Math.min(active.length, coursePayments[active.id]?.paidLessons || 0) : 0;
    const nextNumber = Math.round(((active ? active.planned : 0) + Number(form.duration || 60) / 60) * 10) / 10;
    return nextNumber > paid ? `Це заняття доведе прогрес до ${formatCourseUnits(nextNumber)}, але оплачено лише ${paid} із ${type.courseLength}.` : '';
  }, [form.type, form.student, form.duration, lessons, lessonTypes, coursePayments, editing]);
  const extendCourse = (courseId: string, alsoPay: boolean) => {
    const course = studentCourses.find(item => item.id === courseId);
    if (!course || course.closed) return;
    const nextLength = course.length + 1;
    setLessons(prev => prev.map(lesson => lesson.courseCycleId === courseId
      ? { ...lesson, courseLengthSnapshot: nextLength }
      : lesson));
    if (alsoPay) {
      setCoursePayments(prev => ({ ...prev, [courseId]: {
        ...prev[courseId],
        paidLessons: Math.min(nextLength, Math.max(0, prev[courseId]?.paidLessons ?? 0) + 1),
      }}));
    }
  };
  const openStudentCard = (lesson: Lesson) => {
    setSelectedStudentName(lesson.student);
    setSelectedServerStudentContext(lesson.isServer && lesson.organizationId && lesson.serverStudentId
      ? { organizationId: lesson.organizationId, studentId: lesson.serverStudentId, schoolName: lesson.school }
      : null);
    setStudentCardVisible(true);
  };
  const openStudentLessonForm = (student: Student) => {
    if (!canCreateLocalLessons) return;
    const activeCourse = getCourseCycles(lessons, lessonTypes, student.name).find(course => course.active && coursePayments[course.id]?.closed !== true);
    setStudentsListVisible(false);
    setActiveTab('home');
    openNew();
    setPhoneCountry(findPhoneCountry(student.phone));
    setForm(prev => ({ ...prev, student: student.name, studentPhone: student.phone, ...(activeCourse ? { type: activeCourse.type } : {}) }));
  };
  const closeStudentEditor = () => {
    setStudentEditorVisible(false);
    setStudentsListVisible(true);
  };
  const openNewStudentEditor = () => {
    setStudentsListVisible(false);
    setEditingStudentId('');
    setStudentNameDraft('');
    setStudentPhoneDraft('');
    setPhoneCountry(findPhoneCountry(''));
    setPhoneCountryTarget('student');
    setStudentTelegramDraft('');
    setStudentEditorMode('create');
    setStudentEditorVisible(true);
  };
  const openStudentEditor = (student: Student) => {
    setStudentsListVisible(false);
    setStudentEditorMode('edit');
    setEditingStudentId(student.id);
    setStudentNameDraft(student.name);
    setStudentPhoneDraft(student.phone);
    setPhoneCountry(findPhoneCountry(student.phone));
    setPhoneCountryTarget('student');
    setStudentTelegramDraft(student.telegram || '');
    setStudentEditorVisible(true);
  };
  const saveStudentEdits = () => {
    const current = students.find(item => item.id === editingStudentId);
    const name = studentNameDraft.trim().replace(/\s+/g, ' ');
    const phone = formatPhone(studentPhoneDraft, phoneCountry);
    const telegram = studentTelegramDraft.trim().replace(/^@+/, '');
    if ((studentEditorMode === 'edit' && !current) || !name) {
      localizedAlert('Не вказано ім’я', 'Вкажіть ім’я та прізвище учня.');
      return;
    }
    if (students.some(item => item.id !== editingStudentId && normalizeStudentName(item.name) === normalizeStudentName(name))) {
      localizedAlert('Такий учень уже є', 'У довіднику вже існує учень із таким ім’ям.');
      return;
    }
    if (telegram && !/^[A-Za-z0-9_]{5,32}$/.test(telegram)) {
      localizedAlert('Некоректний Telegram нікнейм', 'Вкажіть нікнейм довжиною 5–32 символи: латинські літери, цифри або підкреслення.');
      return;
    }
    if (studentEditorMode === 'create') {
      const newStudent: Student = { id: `student-${Date.now()}`, name, phone, telegram };
      setStudents(prev => [...prev, newStudent]);
    } else if (current) {
      setStudents(prev => prev.map(item => item.id === editingStudentId ? { ...item, name, phone, telegram } : item));
      setLessons(prev => prev.map(lesson => normalizeStudentName(lesson.student) === normalizeStudentName(current.name) ? { ...lesson, student: name, studentPhone: phone } : lesson));
      setSelectedStudentName(prev => normalizeStudentName(prev) === normalizeStudentName(current.name) ? name : prev);
    }
    setStudentEditorVisible(false);
    setStudentsListVisible(true);
  };
  const confirmDeleteStudent = (student: Student) => {
    localizedAlert('Видалити учня з довідника?', `Учня «${student.name}» буде видалено лише з довідника. Усі заняття та історія залишаться без змін.`, [
      { text: 'Скасувати', style: 'cancel' },
      { text: 'Видалити', style: 'destructive', onPress: () => setStudents(prev => prev.filter(item => item.id !== student.id)) },
    ]);
  };
  const runStudentContactAction = async (action: 'call' | 'viber' | 'telegram') => {
    const phone = selectedStudentPhone.trim();
    const telegram = selectedStudentTelegram.trim().replace(/^@+/, '');
    if (action === 'telegram' && telegram) {
      try {
        await Linking.openURL(`https://t.me/${telegram}`);
      } catch {
        localizedAlert('Не вдалося відкрити Telegram', 'Перевірте нікнейм та наявність Telegram.');
      }
      return;
    }
    if (!phone) {
      localizedAlert('Немає номера', 'Спочатку додайте номер телефону учня або Telegram нікнейм.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    const internationalPhone = phone.replace(/[^\d+]/g, '');
    try {
      if (action === 'call') {
        await Linking.openURL(`tel:${internationalPhone}`);
        return;
      }
      if (action === 'viber') {
        await Linking.openURL(`viber://chat?number=${encodeURIComponent(internationalPhone)}`);
        return;
      }
      try {
        await Linking.openURL(`tg://resolve?phone=${digits}`);
      } catch {
        await Linking.openURL(`https://t.me/+${digits}`);
      }
    } catch {
      const message = action === 'viber'
        ? 'Не вдалося відкрити Viber. Перевірте, чи він оновлений і чи дозволено відкривати посилання.'
        : action === 'call'
          ? 'Не вдалося відкрити застосунок для дзвінків.'
          : 'Не вдалося відкрити Telegram.';
      localizedAlert('Не вдалося виконати дію', message);
    }
  };
  // Monthly figures follow the calendar month currently displayed and retain all historical records.
  const selectedMonthKey = `${selectedDate.getFullYear()}-${pad(selectedDate.getMonth() + 1)}`;
  const monthLessons = useMemo(
    () => lessons.filter(item => item.date.slice(0, 7) === selectedMonthKey),
    [lessons, selectedMonthKey]
  );
  // Match the existing daily finance convention: sum recorded price/rent values regardless of lesson status.
  const monthIncome = monthLessons.reduce((sum, item) => sum + (item.paymentReceived === true ? Number(item.receivedAmount || item.price || 0) : 0), 0);
  const monthPayments = useMemo(
    () => monthLessons.filter(item => item.paymentReceived === true).slice().sort((a, b) => (b.date + ' ' + b.time).localeCompare(a.date + ' ' + a.time)),
    [monthLessons]
  );
  const monthCosts = monthLessons.reduce((sum, item) => sum + Number(item.rent || 0), 0);
  const monthCompleted = monthLessons.filter(item => item.status === 'completed').length;
  const monthPlanned = monthLessons.filter(item => ['scheduled', 'needs_confirmation'].includes(item.status || 'scheduled')).length;

  const openNextAvailableLesson = () => {
    if (!canCreateLocalLessons) return;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let dayOffset = 0; dayOffset < 366; dayOffset++) {
      const candidateDate = new Date(today);
      candidateDate.setDate(today.getDate() + dayOffset);
      const key = dateKey(candidateDate);
      const dayLessonsForSearch = lessons.filter(item =>
        item.date === key && !['cancelled', 'no_show'].includes(item.status || 'scheduled')
      );
      for (let hour = 9; hour <= 19; hour++) {
        const start = new Date(candidateDate.getFullYear(), candidateDate.getMonth(), candidateDate.getDate(), hour, 0, 0, 0);
        const end = new Date(start.getTime() + 60 * 60 * 1000);
        if (start.getTime() <= now.getTime() || end.getHours() > 20 || (end.getHours() === 20 && end.getMinutes() > 0)) continue;
        const startMinutes = hour * 60;
        const endMinutes = startMinutes + 60;
        const isFree = dayLessonsForSearch.every(item => {
          const occupiedStart = minutesOf(item.time);
          const occupiedEnd = occupiedStart + item.duration;
          return startMinutes >= occupiedEnd || endMinutes <= occupiedStart;
        });
        if (isFree) {
          setSelectedDate(candidateDate);
          openNew(`${pad(hour)}:00`);
          return;
        }
      }
    }
    localizedAlert('Не знайдено вільного часу', 'Не вдалося знайти вільний годинний слот у найближчі 365 днів.');
  };

  // Personal Android workspace is independent of school memberships. School membership only governs server-side school actions.
  const canCreateLocalLessons = canCreatePersonalLessons(mobileSession?.organizations || []);
  // Android-created lessons are personal/local; connected school lessons are created by school admins on the web.
  const creatableSchools = schools.filter(item => item.active && (!mobileSession || item.source === 'manual'));
  const openNew = (time?: string) => {
    if (!canCreateLocalLessons) {
      localizedAlert('Створення через Android недоступне', 'Для підключеної мотошколи заняття створює адміністратор на вебі. В Android можна переглядати призначені заняття та змінювати їхній час.');
      return;
    }
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    setEditing(null);
    setVoiceTranscript(''); setVoiceFinal(false);
    const activeSchools = creatableSchools;
    const activeTypes = lessonTypes.filter(item => item.active);
    setPhoneCountry(PHONE_COUNTRIES[0]);
    setForm({ time: time || '09:00', duration: '60', student: '', studentPhone: '', school: activeSchools.length === 1 ? activeSchools[0].name : '', schoolId: activeSchools.length === 1 ? activeSchools[0].id : '', type: activeTypes.length === 1 ? activeTypes[0].name : '', price: '', rent: '', comment: '', paymentReceived: false, receivedAmount: '', paidLessons: '0' });
    setModalVisible(true);
  };
  const getSchoolDirectoryId = (lesson: Lesson) => {
    if (lesson.schoolSource === 'organization') return '';
    const linked = lesson.schoolId ? schools.find(item => item.id === lesson.schoolId) : undefined;
    if (linked) return linked.id;
    const matches = schools.filter(item => item.name === lesson.school && item.source === 'manual');
    return matches.length === 1 ? matches[0].id : '';
  };
  const openRemoteEdit = (lesson: Lesson) => {
    setRemoteEditing(lesson);
    setRemoteEditDate(lesson.date);
    setRemoteEditTime(lesson.time);
    setRemoteEditDuration(String(lesson.duration));
  };
  const saveRemoteStatus = async (status: LessonStatus) => {
    if (!remoteEditing || !mobileSession || !remoteEditing.serverLessonId || remoteEditBusy || remoteEditing.status === status) return;
    const labels: Record<string,string> = { scheduled: 'Заплановано', completed: 'Проведено', no_show: 'Неявка' };
    const currentLabel = labels[remoteEditing.status || 'scheduled'] || 'Заплановано';
    const nextLabel = labels[status] || status;
    localizedAlert('Змінити статус заняття?', `Статус зміниться з «${currentLabel}» на «${nextLabel}». Зміна буде збережена в мотошколі.`, [
      { text: 'Не змінювати', style: 'cancel' },
      { text: 'Підтвердити', onPress: () => { void (async () => {
        setRemoteEditBusy(true);
        try {
          const updated = await updateRemoteLesson(mobileSession, remoteEditing.organizationId || '', remoteEditing.serverLessonId!, { status });
          setServerCalendarLessons(previous => previous.map(item => item.id === updated.id ? { ...item, status: updated.status } : item));
          setRemoteEditing(previous => previous && previous.serverLessonId === updated.id ? { ...previous, status: updated.status as LessonStatus } : previous);
          localizedAlert('Статус оновлено', `Заняття тепер має статус «${nextLabel}».`);
          setSyncTrigger(value => value + 1);
        } catch (error) {
          localizedAlert('Не вдалося змінити статус', error instanceof Error ? error.message : 'Перевірте з’єднання та права доступу.');
        } finally { setRemoteEditBusy(false); }
      })(); } },
    ]);
  };
  const saveRemotePayment = async (paymentReceived: boolean) => {
    if (!remoteEditing || !mobileSession || !remoteEditing.serverLessonId || remoteEditBusy || remoteEditing.paymentReceived === paymentReceived) return;
    setRemoteEditBusy(true);
    try {
      const updated = await updateRemoteLesson(mobileSession, remoteEditing.organizationId || '', remoteEditing.serverLessonId, { paymentReceived });
      setServerCalendarLessons(previous => previous.map(item => item.id === updated.id ? { ...item, paymentReceived } : item));
      setRemoteEditing(previous => previous && previous.serverLessonId === updated.id ? { ...previous, paymentReceived } : previous);
      setSyncTrigger(value => value + 1);
    } catch (error) {
      localizedAlert('Не вдалося змінити оплату', error instanceof Error ? error.message : 'Перевірте з’єднання та права доступу.');
    } finally { setRemoteEditBusy(false); }
  };
  const saveRemoteEdit = async () => {
    if (!remoteEditing || !mobileSession || !remoteEditing.serverLessonId || remoteEditBusy) return;
    const duration = Number(remoteEditDuration);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(remoteEditDate) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(remoteEditTime) || !Number.isInteger(duration) || duration < 15 || duration > 1440 || duration % 15 !== 0) {
      localizedAlert('Перевірте дату, час і тривалість', 'Тривалість має бути від 15 хвилин і кратною 15.'); return;
    }
    const [year,month,day] = remoteEditDate.split('-').map(Number);
    const parsedDate = new Date(year,month-1,day);
    if (parsedDate.getFullYear() !== year || parsedDate.getMonth() !== month-1 || parsedDate.getDate() !== day) { localizedAlert('Некоректна дата','Вкажіть реальну календарну дату.'); return; }
    const [hour,minute] = remoteEditTime.split(':').map(Number);
    const start = new Date(year,month-1,day,hour,minute,0,0);
    const end = new Date(start.getTime()+duration*60_000);
    if (hour*60+minute < HOUR_START*60 || hour*60+minute+duration > HOUR_END*60) { localizedAlert('Поза робочим графіком','Заняття має повністю розміщуватися в межах 07:00–22:00.'); return; }
    const overlaps = findOverlappingLessons(calendarLessons.filter(item => item.id !== remoteEditing.id && item.date === remoteEditDate), remoteEditTime, duration);
    if (overlaps.remote.length) { localizedAlert('Час уже зайнятий','У календарі мотошколи вже є інше заняття в цей проміжок.'); return; }
    if (!remoteEditing.organizationId) { localizedAlert('Не вдалося зберегти','Не знайдено мотошколу для цього заняття.'); return; }
    setRemoteEditBusy(true);
    try {
      const updated = await updateRemoteLesson(mobileSession, remoteEditing.organizationId || '', remoteEditing.serverLessonId, { startsAt:start.toISOString(), endsAt:end.toISOString(), durationMinutes:duration });
      setServerCalendarLessons(previous => previous.map(item => item.id === updated.id ? { ...item, startsAt:updated.startsAt, endsAt:updated.endsAt, durationMinutes:updated.durationMinutes, status:updated.status, notes:updated.notes } : item));
      setRemoteEditing(null);
      localizedAlert('Заняття оновлено','Новий час і тривалість збережено на сервері мотошколи.');
      setSyncTrigger(value => value + 1);
    } catch (error) {
      localizedAlert('Не вдалося зберегти заняття', error instanceof Error ? error.message : 'Перевірте з’єднання та права доступу.');
    } finally { setRemoteEditBusy(false); }
  };
  const openEdit = (lesson: Lesson) => {
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    setSelectedDate(new Date(`${lesson.date}T12:00:00`));
    setEditing(lesson);
    setPhoneCountry(findPhoneCountry(lesson.studentPhone || students.find(item => normalizeStudentName(item.name) === normalizeStudentName(lesson.student))?.phone || ''));
    setForm({ time: lesson.time, duration: String(lesson.duration), student: lesson.student, studentPhone: lesson.studentPhone || students.find(item => normalizeStudentName(item.name) === normalizeStudentName(lesson.student))?.phone || '', school: lesson.school, schoolId: getSchoolDirectoryId(lesson), type: getLessonTypeForLesson(lesson, lessonTypes)?.name || lesson.type, price: lesson.price, rent: lesson.rent, comment: lesson.comment, paymentReceived: lesson.paymentReceived === true, receivedAmount: lesson.receivedAmount || lesson.price || '', paidLessons: '0' });
    setModalVisible(true);
  };
  const copyLesson = (lesson: Lesson) => {
    if (!canCreateLocalLessons) return;
    const nextDate = new Date(`${lesson.date}T12:00:00`);
    nextDate.setDate(nextDate.getDate() + 1);
    setSelectedDate(nextDate);
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    setEditing(null);
    setPhoneCountry(findPhoneCountry(lesson.studentPhone || students.find(item => normalizeStudentName(item.name) === normalizeStudentName(lesson.student))?.phone || ''));
    setForm({ time: lesson.time, duration: String(lesson.duration), student: lesson.student, studentPhone: lesson.studentPhone || students.find(item => normalizeStudentName(item.name) === normalizeStudentName(lesson.student))?.phone || '', school: lesson.school, schoolId: getSchoolDirectoryId(lesson), type: getLessonTypeForLesson(lesson, lessonTypes)?.name || lesson.type, price: lesson.price, rent: lesson.rent, comment: lesson.comment, paymentReceived: lesson.paymentReceived === true, receivedAmount: lesson.receivedAmount || lesson.price || '', paidLessons: '0' });
    setModalVisible(true);
  };
  const selectedSchool = schools.find(item => item.id === form.schoolId);
  const selectedSchoolAllowedForLocalCreation = !selectedSchool || selectedSchool.source !== 'organization' || !mobileSession || mobileSession.organizations.some(organization => organization.organizationId === selectedSchool.organizationId && organization.organizationType === 'school');
  const selectedOrganizationId = selectedSchool?.source === 'organization' ? selectedSchool.organizationId : undefined;
  const selectedSchoolIdentityUnavailable = selectedSchool?.source === 'organization' && (!selectedSchool.organizationId || !selectedSchool.schoolId);
  const schoolSelectionAmbiguous = Boolean(form.school.trim() && !form.schoolId);
  const organizationSlotSettings = selectedOrganizationId ? organizationSlotStepsByOrganization[selectedOrganizationId] : undefined;
  const schoolSlotStep = organizationSlotSettings?.school ?? 0;
  const instructorSlotStep = organizationSlotSettings?.instructor ?? 0;
  const organizationRulesUnavailable = Boolean(selectedOrganizationId && (!organizationSlotSettings || schoolSlotStep < 0 || instructorSlotStep < 0));
  const effectiveSlotStep = selectedOrganizationId ? Math.max(schoolSlotStep, instructorSlotStep) : personalSlotStep;
  const allowedMinutes = effectiveSlotStep === 60 ? ['00'] : effectiveSlotStep === 30 ? ['00','30'] : effectiveSlotStep === 15 ? ['00','15','30','45'] : Array.from({length:60},(_,i)=>pad(i));
  const adjustStartHour = (delta: number) => {
    const [hour, minute] = form.time.split(':');
    const nextHour = Math.min(23, Math.max(0, Number(hour) + delta));
    setField('time', `${pad(nextHour)}:${minute || '00'}`);
  };
  const adjustStartMinute = (delta: number) => {
    const currentMinute = form.time.slice(3, 5);
    const currentIndex = allowedMinutes.indexOf(currentMinute);
    const baseIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = (baseIndex + delta + allowedMinutes.length) % allowedMinutes.length;
    setField('time', `${form.time.slice(0, 2)}:${allowedMinutes[nextIndex]}`);
  };
  const saveLesson = () => {
    if (!editing && (!canCreateLocalLessons || !selectedSchoolAllowedForLocalCreation)) {
      localizedAlert('Створення через Android недоступне', 'Для підключеної мотошколи заняття створює адміністратор на вебі. В Android можна створювати лише приватні заняття.');
      return;
    }
    if (schoolSelectionAmbiguous) { localizedAlert('Потрібно уточнити мотошколу', 'Не вдалося однозначно визначити мотошколу. Обери конкретний запис із позначкою «ПРИЄДНАНА» або «ЛОКАЛЬНА».'); return; }
    if (selectedSchoolIdentityUnavailable) { localizedAlert('Школа ще не синхронізована', 'Дочекайся, поки Android отримає підтверджену назву та ідентифікатор мотошколи із сервера.'); return; }
    if (organizationRulesUnavailable) { localizedAlert('Налаштування мотошколи недоступні', 'Підключись до мережі та повтори спробу. Приватні заняття можна створювати автономно.'); return; }
    const timePattern = new RegExp('^([01]\\d|2[0-3]):(' + allowedMinutes.join('|') + ')$');
    const duration = Number(form.duration);
    if (!form.student.trim()) {
      localizedAlert('Потрібно вказати учня', 'Заповніть ім’я учня перед збереженням.');
      return;
    }
    if (!form.type.trim()) {
      localizedAlert('Потрібно обрати тип заняття', 'Спочатку створіть тип заняття в налаштуваннях довідників і виберіть його у формі.');
      return;
    }
    if (!timePattern.test(form.time)) {
      localizedAlert('Некоректний час', effectiveSlotStep > 0 ? 'Початок заняття має відповідати кроку ' + effectiveSlotStep + ' хвилин.' : 'Перевірте формат часу.');
      return;
    }
    if (!Number.isFinite(duration) || duration < 15 || duration % 15 !== 0) {
      localizedAlert('Некоректна тривалість', 'Тривалість має бути не меншою за 15 хвилин і кратною 15.');
      return;
    }
    const start = minutesOf(form.time);
    const end = start + duration;
    if (end > 24 * 60) {
      localizedAlert('Заняття поза межами доби', 'Особисте заняття має завершитися до 24:00.');
      return;
    }
    const sameDayLessons = calendarLessons.filter(item => item.date === dateKey(selectedDate) && item.id !== editing?.id);
    const conflicts = findOverlappingLessons(sameDayLessons, form.time, duration);
    if (conflicts.local.length > 0) {
      const latestStart = 24 * 60 - duration;
      const candidates: number[] = [];
      for (let candidate = 0; candidate <= latestStart; candidate += 15) {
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
    if (conflicts.remote.length > 0) {
      const details = conflicts.remote.slice(0, 3)
        .map(item => `${item.school || 'мотошкола'} · ${item.time} · ${item.student}`)
        .join('\\n');
      localizedAlert(
        'Перетин із заняттям мотошколи',
        `${details}\\n\\nПервинне заняття буде збережено. Конфлікт відображається в єдиному календарі та може бути узгоджений окремо.`,
      );
    }
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    const studentName = form.student.trim().replace(/\s+/g, ' ');
    const normalizedName = normalizeStudentName(studentName);
    const existingStudent = students.find(item => normalizeStudentName(item.name) === normalizedName);
    const studentPhone = form.studentPhone.trim() || existingStudent?.phone || '';
    const selectedType = lessonTypes.find(item => item.name === form.type);
    const courseLength = selectedType?.courseLength;
    const editingTypeId = editing?.typeId || lessonTypes.find(item => item.name === editing?.type)?.id;
    const editingKeepsCycle = Boolean(courseLength && editing?.courseCycleId && normalizeStudentName(editing.student) === normalizedName && editingTypeId === selectedType?.id);
    const allStudentCycles = getCourseCycles(lessons, lessonTypes, studentName);
    const targetCycles = getCourseCycles(lessons.filter(item => item.id !== editing?.id), lessonTypes, studentName);
    const activeCycles = targetCycles.filter(cycle => cycle.active && coursePayments[cycle.id]?.closed !== true);
    const activeCycle = activeCycles[0];
    const editingCycle = editingKeepsCycle ? allStudentCycles.find(cycle => cycle.id === editing!.courseCycleId) : undefined;
    const isEditingHistoricalCycle = Boolean(editingCycle && !editingCycle.active);
    const isEditingSameActiveCycle = Boolean(editingCycle?.active && editingCycle.id === (activeCycle?.id || editingCycle.id));
    if (courseLength && activeCycles.length > 1) {
      localizedAlert('Потрібна перевірка курсів', 'У цього учня знайдено кілька незавершених циклів. Спочатку перевірте їхню історію, щоб не створити паралельний курс.');
      return;
    }
    if (courseLength && editingCycle?.active && activeCycle && activeCycle.id !== editingCycle.id) {
      localizedAlert('Виявлено два активні курси', 'Не можна змінювати цей курс, доки інший активний курс учня не буде завершено.');
      return;
    }
    if (selectedType?.id === 'trial' && !['cancelled','no_show'].includes(editing?.status || 'scheduled') && lessons.some(item => item.id !== editing?.id && normalizeStudentName(item.student) === normalizedName && (getLessonTypeForLesson(item,lessonTypes)?.id === 'trial' || item.type === 'Пробне заняття') && !['cancelled','no_show'].includes(item.status || 'scheduled'))) {
      localizedAlert('Пробне заняття вже було', 'Для одного учня можна провести лише одне пробне заняття.');
      return;
    }
    if (courseLength && activeCycle && !isEditingSameActiveCycle && !isEditingHistoricalCycle && activeCycle.typeId !== selectedType?.id) {
      Alert.alert(t('Курс ще не завершено'), `${t('Активний курс учня')}: ${activeCycle.type} (${activeCycle.completed}/${activeCycle.length} ${t('проведено')}). ${t('Спочатку завершіть його або продовжте цей курс.')}`);
      return;
    }
    if (courseLength && activeCycle && !isEditingSameActiveCycle && !isEditingHistoricalCycle && activeCycle.typeId === selectedType?.id && activeCycle.planned + duration / 60 > activeCycle.length) {
      localizedAlert('Усі заняття курсу вже заплановані', 'Скасуйте або позначте як такі, що не відбулися, одне із занять, перш ніж додавати ще одне.');
      return;
    }
    const lockedCycle = courseLength ? (editingKeepsCycle ? editingCycle : activeCycle?.typeId === selectedType?.id ? activeCycle : undefined) : undefined;
    const paidLessonsForNewCourse = courseLength && !lockedCycle ? Number(form.paidLessons || 0) : undefined;
    if (paidLessonsForNewCourse !== undefined && (!Number.isInteger(paidLessonsForNewCourse) || paidLessonsForNewCourse < 0 || paidLessonsForNewCourse > (courseLength || 0))) {
      localizedAlert('Некоректна кількість', `Вкажіть кількість оплачених занять від 0 до ${courseLength}.`);
      return;
    }
    const effectiveType = lockedCycle?.type || selectedType?.name || form.type;
    const effectiveSchool = lockedCycle?.lessons[0]?.school || form.school.trim() || 'Без мотошколи';
    const courseCycleId = courseLength
      ? (editingKeepsCycle ? editing!.courseCycleId : activeCycle?.id || `course-${Date.now()}-${Math.random().toString(36).slice(2)}`)
      : undefined;
    const lesson: Lesson = {
      id: editing?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      date: dateKey(selectedDate), time: form.time, duration,
      student: studentName, studentPhone, school: effectiveSchool,
      ...(selectedSchool ? { schoolId: selectedSchool.source === 'organization' ? selectedSchool.schoolId : selectedSchool.id, schoolSource: selectedSchool.source, ...(selectedSchool.source === 'organization' && selectedSchool.organizationId ? { organizationId: selectedSchool.organizationId } : {}) } : {}),
      color: selectedSchool?.color || getSchoolColor(effectiveSchool, editing?.color || DEFAULT_LESSON_COLOR),
      type: effectiveType, ...(selectedType ? { typeId: selectedType.id } : editing?.typeId ? { typeId: editing.typeId } : {}), price: form.price, rent: form.rent, comment: form.comment,
      status: editing?.status || 'scheduled', paymentReceived: form.paymentReceived, receivedAmount: form.paymentReceived ? (form.receivedAmount || form.price) : '', ...(courseCycleId ? { courseCycleId, courseLessonNumber: 1 } : {}), ...(courseLength ? { courseLengthSnapshot: editing?.courseLengthSnapshot || courseLength } : {}),
    };
    setStudents(prev => {
      const index = prev.findIndex(item => normalizeStudentName(item.name) === normalizedName);
      const record = { ...(index >= 0 ? prev[index] : {}), id: index >= 0 ? prev[index].id : normalizedName, name: studentName, phone: studentPhone, telegram: index >= 0 ? (prev[index].telegram || '') : '' };
      return index >= 0 ? prev.map((item, i) => i === index ? record : item) : [...prev, record];
    });
    const nextLessons = renumberLocalCourseLessons(editing
      ? lessons.map(item => item.id === editing.id ? lesson : item)
      : [...lessons, lesson]);
    setLessons(nextLessons);
    if (courseLength && courseCycleId && paidLessonsForNewCourse !== undefined) {
      setCoursePayments(prev => ({ ...prev, [courseCycleId]: { ...prev[courseCycleId], paidLessons: paidLessonsForNewCourse } }));
    }
    if (Platform.OS !== 'web') {
      const affectedLessons = nextLessons.filter(item =>
        normalizeStudentName(item.student) === normalizedName && (item.id === lesson.id || googleEventIds[item.id])
      );
      const affectedIds = new Set(affectedLessons.map(item => item.id));
      setSyncQueue(prev => [
        ...prev.filter(item => !affectedIds.has(item.lessonId)),
        ...affectedLessons.map(item => ({
          lessonId: item.id, operation: 'upsert' as const, lesson: item, eventId: googleEventIds[item.id],
        })),
      ]);
    }
    setModalVisible(false);
  };
  const updateLessonStatus = (lesson: Lesson, status: LessonStatus) => {
    const names: Record<LessonStatus,string> = {scheduled:t('Заплановано'),completed:t('Проведено'),no_show:t('Не відбулося'),cancelled:t('Скасовано'),needs_confirmation:t('Потребує підтвердження')};
    const apply=()=>{
      const updated={...lesson,status};
      const nextLessons=lessons.map(item=>item.id===lesson.id?updated:item);
      setLessons(nextLessons);
      if(Platform.OS!=='web') {
        const affected=nextLessons.filter(item =>
          normalizeStudentName(item.student)===normalizeStudentName(lesson.student) &&
          (item.id===lesson.id || googleEventIds[item.id])
        );
        const affectedIds=new Set(affected.map(item=>item.id));
        setSyncQueue(prev=>[
          ...prev.filter(item=>!affectedIds.has(item.lessonId)),
          ...affected.map(item=>({lessonId:item.id,operation:'upsert' as const,lesson:item,eventId:googleEventIds[item.id]})),
        ]);
      }
      setEditing(updated);
    };
    if(status==='completed'||lesson.status==='completed') localizedAlert('Підтвердження статусу',`Змінити статус на «${names[status]}»?`,[{text:'Ні',style:'cancel'},{text:'Підтвердити',onPress:apply}]); else apply();
  };
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const acceptResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const action = response.actionIdentifier;
      const data = response.notification.request.content.data as { lessonId?: string };
      if (data?.lessonId && ['completed','no_show','later'].includes(action)) {
        setPendingNotificationAction({ lessonId: data.lessonId, action });
      }
      Notifications.clearLastNotificationResponseAsync().catch(() => {});
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(acceptResponse);
    Notifications.getLastNotificationResponseAsync().then(acceptResponse).catch(() => {});
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!pendingNotificationAction || !storageReady) return;
    const { lessonId, action } = pendingNotificationAction;
    setPendingNotificationAction(null);
    if (action === 'later') return;
    const lesson = lessons.find(item => item.id === lessonId);
    if (!lesson) return;
    updateLessonStatus(lesson, action === 'completed' ? 'completed' : 'no_show');
  }, [pendingNotificationAction, storageReady, lessons]);

  const deleteLesson = () => {
    if (editing) {
      const removed = editing;
      const lessonId = removed.id;
      const nextLessons = renumberLocalCourseLessons(lessons.filter(item => item.id !== lessonId));
      setLessons(nextLessons);
      if (Platform.OS !== 'web') {
        const affected = nextLessons.filter(item =>
          normalizeStudentName(item.student) === normalizeStudentName(removed.student) && googleEventIds[item.id]
        );
        const affectedIds = new Set(affected.map(item => item.id));
        const eventId = googleEventIds[lessonId];
        setSyncQueue(prev => [
          ...prev.filter(item => item.lessonId !== lessonId && !affectedIds.has(item.lessonId)),
          { lessonId, operation: 'delete', ...(eventId ? { eventId } : {}) },
          ...affected.map(item => ({
            lessonId: item.id, operation: 'upsert' as const, lesson: item, eventId: googleEventIds[item.id],
          })),
        ]);
      }
    }
    setModalVisible(false);
  };
  const changeDay = (delta: number) => setSelectedDate(d => { const next = new Date(d); next.setDate(next.getDate() + delta); return next; });
  const openDatePicker = () => { setCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)); setDatePickerVisible(true); };
  const changeCalendarMonth = (delta: number) => setCalendarMonth(month => new Date(month.getFullYear(), month.getMonth() + delta, 1));
  const daySwipePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, gesture) =>
      Math.abs(gesture.dx) > 18 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25,
    onPanResponderMove: (_event, gesture) => {
      swipeX.setValue(Math.max(-110, Math.min(110, gesture.dx * 0.42)));
    },
    onPanResponderRelease: (_event, gesture) => {
      if (Math.abs(gesture.dx) > 55 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.2) {
        const direction = gesture.dx < 0 ? 1 : -1;
        changeDay(direction);
        // A short directional settle makes the day change perceptible without delaying input.
        swipeX.setValue(direction > 0 ? 24 : -24);
      }
      Animated.spring(swipeX, { toValue: 0, useNativeDriver: true, stiffness: 240, damping: 24, mass: 0.7 }).start();
    },
    onPanResponderTerminate: () => {
      Animated.spring(swipeX, { toValue: 0, useNativeDriver: true }).start();
    },
  }), []);
  const startVoiceRecognition = async () => {
    if (!canCreateLocalLessons || voiceStarting || voiceRecognizing) return;
    voiceFailureAlertShownRef.current = false;
    voiceFinalReceivedRef.current = false;
    setVoiceStarting(true);
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        showVoiceFailure();
        return;
      }
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        showVoiceFailure();
        return;
      }
      setVoiceTranscript('');
      setVoiceFinal(false);
      const contextualStrings = [...students.map(item => item.name), ...schools.map(item => item.name), ...lessonTypes.map(item => item.name)].slice(0,100);
      ExpoSpeechRecognitionModule.start({
        lang: getLocale(),
        interimResults: true,
        maxAlternatives: 1,
        continuous: false,
        addsPunctuation: false,
        contextualStrings,
      });
    } catch (_) {
      showVoiceFailure();
    }
  };
  useEffect(() => {
    if (!voiceFinal || !voiceTranscript.trim()) return;
    const parsed = parseVoiceLessonTranscript(voiceTranscript, students, schools, lessonTypes);
    if (parsed.date) setSelectedDate(new Date(parsed.date + 'T12:00:00'));
    setEditing(null);
    setTimeSuggestions([]);
    setTimeConflictDetected(false);
    const recognizedStudent = students.find(item => normalizeStudentName(item.name) === normalizeStudentName(parsed.fields.student || ''));
    const recognizedCourses = recognizedStudent ? getCourseCycles(lessons, lessonTypes, recognizedStudent.name).filter(course => course.active && coursePayments[course.id]?.closed !== true) : [];
    setForm({
      time: '09:00', duration: '60', student: '', studentPhone: '', school: '', schoolId: '',
      type: '', price: '', rent: '', comment: '', paymentReceived: false, receivedAmount: '', paidLessons: '0',
      ...parsed.fields,
      ...(recognizedCourses.length === 1 ? { type: recognizedCourses[0].type, school: recognizedCourses[0].lessons[0]?.school || parsed.fields.school || '', price: '', rent: '', paymentReceived: false, receivedAmount: '' } : recognizedCourses.length > 1 ? { type: '', price: '', rent: '', paymentReceived: false, receivedAmount: '' } : {}),
      schoolId: schools.filter(item => item.name === (recognizedCourses.length === 1 ? recognizedCourses[0].lessons[0]?.school || parsed.fields.school || '' : parsed.fields.school || '')).length === 1 ? schools.find(item => item.name === (recognizedCourses.length === 1 ? recognizedCourses[0].lessons[0]?.school || parsed.fields.school || '' : parsed.fields.school || ''))?.id || '' : '',
      ...(recognizedStudent ? { studentPhone: recognizedStudent.phone } : {}),
    });
    setModalVisible(true);
    setVoiceFinal(false);
  }, [voiceFinal, voiceTranscript, students, schools, lessonTypes, lessons, coursePayments]);
  const setField = (key: keyof typeof form, value: string) => {
    if (key === 'time' || key === 'duration') { setTimeSuggestions([]); setTimeConflictDetected(false); }
    if (key === 'student') setStudentSuggestionDismissed(false);
    setForm(prev => ({ ...prev, [key]: value, ...(key === 'school' ? { schoolId: schools.filter(item => item.name === value).length === 1 ? schools.find(item => item.name === value)?.id || '' : '' } : {}) }));
  };
  const selectExistingStudent = (student: Student) => {
    setStudentSuggestionDismissed(true);
    const activeCourses = getCourseCycles(lessons, lessonTypes, student.name).filter(course => course.active && coursePayments[course.id]?.closed !== true);
    setPhoneCountry(findPhoneCountry(student.phone));
    setForm(prev => ({ ...prev, student: student.name, studentPhone: student.phone,
      ...(activeCourses.length === 1 ? { type: activeCourses[0].type, school: activeCourses[0].lessons[0]?.school || prev.school, schoolId: schools.filter(item => item.name === (activeCourses[0].lessons[0]?.school || prev.school)).length === 1 ? schools.find(item => item.name === (activeCourses[0].lessons[0]?.school || prev.school))?.id || '' : '', price: '', rent: '', paymentReceived: false, receivedAmount: '' } : activeCourses.length > 1 ? { type: '', price: '', rent: '', paymentReceived: false, receivedAmount: '' } : {}),
    }));
  };
  const handleLessonTypeSelect = (type: LessonType) => {
    setForm(prev => ({ ...prev, type: type.name, ...(type.defaultDurationMinutes ? { duration: String(type.defaultDurationMinutes) } : {}), ...(type.courseLength ? { price: '', rent: '', paymentReceived: false, receivedAmount: '' } : type.priceAmount ? { price: type.priceAmount, receivedAmount: type.priceAmount } : {}) }));
  };
  const selectedOrganizationSchoolId = selectedSchool && isOrganizationSchool(selectedSchool) ? selectedSchool.schoolId : undefined;
  const availableLessonTypes = lessonTypes.filter(item => item.active && (
    !item.organizationId ||
    (item.organizationId === selectedSchool?.organizationId &&
      Boolean(selectedOrganizationSchoolId && item.schoolIds?.includes(selectedOrganizationSchoolId)))
  ));
  const selectedLessonType = lessonTypes.find(item => item.name === form.type && (
    !item.organizationId ||
    (item.organizationId === selectedSchool?.organizationId &&
      Boolean(selectedOrganizationSchoolId && item.schoolIds?.includes(selectedOrganizationSchoolId)))
  ));
  const refreshSchoolCatalogCache = (school: School) => {
    if (!isOrganizationSchool(school)) return;
    const key = school.organizationId + ':' + school.schoolId;
    setClearedSchoolCatalogs(previous => previous.filter(value => value !== key));
    setCatalogRefreshKey(value => value + 1);
  };
  const clearSchoolCatalogCache = (school: School) => {
    if (!isOrganizationSchool(school)) return;
    Alert.alert(
      'Очистити локальний довідник школи?',
      `З телефона буде прибрано доступність курсів і разових занять для «${school.name}». Дані інших шкіл, учні, заняття, оплати та історія не зміняться. Щоб завантажити довідник знову, натисніть «Оновити довідник» для цієї школи.`,
      [
        { text: 'Скасувати', style: 'cancel' },
        { text: 'Очистити', style: 'destructive', onPress: () => {
          const key = school.organizationId + ':' + school.schoolId;
          setClearedSchoolCatalogs(previous => {
            return Array.from(new Set([...previous, key]));
          });
          setLessonTypes(previous => previous.map(type => type.organizationId !== school.organizationId || !Array.isArray(type.schoolIds)
            ? type
            : { ...type, schoolIds: type.schoolIds.filter(id => id !== school.schoolId) }));
          setCourseTemplates(previous => previous.map(item => item.organizationId !== school.organizationId
            ? item
            : { ...item, schoolIds: item.schoolIds.filter(id => id !== school.schoolId) }));
        } },
      ],
    );
  };
  const renderCourseTemplateItem = (item: CourseTemplateCache, keyPrefix: string) => (
    <View key={keyPrefix + ':course:' + item.id} style={{borderWidth:1,borderColor:palette.border,borderRadius:9,backgroundColor:palette.input,paddingHorizontal:10,paddingVertical:7,marginBottom:6,opacity:item.active?1:0.65}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
        <View style={{width:7,height:7,borderRadius:4,backgroundColor:item.active?'#16A34A':palette.muted}} />
        <Text numberOfLines={1} style={{flex:1,minWidth:0,fontSize:12,fontWeight:'800',color:item.active?palette.text:palette.muted}}>{item.name}</Text>
        <Text style={{fontSize:10,fontWeight:'700',color:palette.muted}}>{item.totalLessons} занять</Text>
        {!item.active ? <Text style={{fontSize:9,fontWeight:'700',color:palette.muted}}>Неактивний</Text> : null}
      </View>
    </View>
  );

  const renderLessonTypeItem = (item: LessonType, keyPrefix: string) => (
    <View key={keyPrefix + ':' + item.id} style={[styles.settingsItem,{borderColor:palette.border,backgroundColor:palette.input}]}>
      <View style={styles.settingsItemHeader}>
        <View style={{flex:1,minWidth:0,gap:4}}>
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            {item.organizationId ? <Text style={[styles.settingsItemName,{color:item.active ? palette.text : palette.muted}]}>{item.name}</Text> : editingTypeId === item.id ? <TextInput style={[styles.settingsEditInput,{flex:1,color:palette.text,borderColor:palette.border,backgroundColor:palette.panel,minHeight:42}]} value={typeDraft} onChangeText={setTypeDraft} /> : <Text style={[styles.settingsItemName,{color:item.active ? palette.text : palette.muted}]}>{item.name}</Text>}
          </View>
          <View style={styles.settingsItemMeta}><View style={[styles.schoolColorDot,{backgroundColor:item.active?'#16A34A':palette.muted}]} /><Text style={{fontSize:11,color:palette.muted,fontWeight:'600'}}>{item.courseLength ? `Курс · ${item.courseLength} занять` : 'Разове заняття'}{item.active ? '' : ' · Неактивний'}</Text></View>
        </View>
      </View>
      <View style={styles.settingsItemDivider} />
      <View style={styles.settingsItemActions}>
        {item.organizationId ? null : editingTypeId === item.id ? <Pressable accessibilityRole="button" style={styles.settingsSaveAction} onPress={() => saveLessonTypeName(item.id)}><Text style={styles.settingsSaveActionText}>✓  {t('Зберегти')}</Text></Pressable> : <Pressable accessibilityRole="button" style={[styles.settingsActionButton,{borderColor:palette.border,backgroundColor:palette.panel}]} onPress={() => { setEditingTypeId(item.id); setTypeDraft(item.name); }}><Text style={[styles.settingsActionButtonText,{color:palette.text}]}>✎  {t('Змінити')}</Text></Pressable>}
        {!item.organizationId ? <><Pressable accessibilityRole="button" style={[styles.settingsActionButton,{borderColor:'#C2413B',backgroundColor:isDark?'#3A2424':'#FDECEC'}]} onPress={() => deleteLessonType(item)}><Text style={[styles.settingsActionButtonText,{color:'#C2413B'}]}>⌫  {t('Видалити')}</Text></Pressable>
        <Pressable accessibilityRole="button" style={[styles.settingsActionButton,{backgroundColor:item.active?(isDark?'#3A2424':'#FDECEC'):(isDark?'#18372F':'#EAF5F0'),borderColor:item.active?'#C2413B':'#176B55'}]} onPress={() => setLessonTypes(prev => prev.map(type => type.id === item.id ? { ...type, active: !type.active } : type))}><Text style={[styles.settingsActionButtonText,{color:item.active?'#C2413B':'#176B55'}]}>{item.active ? `⏻  ${t('Вимкнути')}` : `✓  ${t('Увімкнути')}`}</Text></Pressable></> : null}
      </View>
    </View>
  );

  const getSchoolColor = (schoolName: string, fallback: string) => schoolName ? (schools.find(item => item.name === schoolName)?.color || fallback) : DEFAULT_LESSON_COLOR;
  const cycleTheme = () => setThemeMode(mode => mode === 'system' ? 'dark' : mode === 'dark' ? 'light' : 'system');
  const themeLabel = themeMode === 'system' ? 'Авто' : themeMode === 'dark' ? 'Темна' : 'Світла';
  const addSchool = () => {
    const name = newSchoolName.trim().replace(/\\s+/g, ' ');
    if (!name) {
      localizedAlert('Вкажіть назву', 'Введіть назву мотошколи.');
      return;
    }
    if (schools.some(item => item.source === 'manual' && item.name.trim().toLowerCase() === name.toLowerCase())) {
      localizedAlert('Така мотошкола вже є', 'Змініть назву або відредагуйте наявний запис.');
      return;
    }
    setSchools(prev => [...prev, { id: `school-${Date.now()}`, name, color: SCHOOL_COLORS[prev.length % SCHOOL_COLORS.length], active: true, source: 'manual' }]);
    setNewSchoolName('');
    setSchoolEditorVisible(false);
  };
  const saveSchoolName = async (id: string) => {
    const current = schools.find(item => item.id === id);
    if (!current) return;
    const name = schoolDraft.trim();
    const duplicate = current.source === 'manual' && schools.some(item => item.id !== id && item.source === 'manual' && item.name.toLowerCase() === name.toLowerCase());
    if (duplicate || (current.source === 'manual' && !name)) {
      localizedAlert('Не вдалося зберегти', 'Перевірте назву мотошколи: вона має бути заповнена й унікальна.');
      return;
    }
    if (current.source === 'organization') {
      if (!mobileSession || !current.organizationId || !current.schoolId) {
        localizedAlert('Немає підключення', 'Щоб змінити колір підключеної мотошколи, увійдіть в Instructor Pro.');
        return;
      }
      try {
        await updateInstructorSchoolColor(mobileSession, {
          organizationId: current.organizationId,
          schoolId: current.schoolId,
          color: schoolColorDraft,
        });
      } catch (error) {
        localizedAlert('Не вдалося зберегти колір', error instanceof Error ? error.message : 'Спробуйте ще раз.');
        return;
      }
    }
    setSchools(prev => prev.map(item => item.id === id ? {
      ...item,
      ...(item.source === 'manual' ? { name } : {}),
      color: schoolColorDraft,
    } : item));
    setEditingSchoolId('');
    setSchoolDraft('');
    setSchoolColorDraft(SCHOOL_COLORS[0]);
  };
  const addLessonType = () => {
    const name = newTypeName.trim();
    if (!name || lessonTypes.some(item => item.name.toLowerCase() === name.toLowerCase())) return;
    const courseLength = typeEditorKind === 'course' ? Math.floor(Number(typeEditorLength)) : undefined;
    if (typeEditorKind === 'course' && (!Number.isFinite(courseLength) || courseLength! < 1 || courseLength! > 200)) {
      localizedAlert('Некоректна кількість', 'Вкажіть кількість занять від 1 до 200.');
      return;
    }
    setLessonTypes(prev => [...prev, { id: `type-${Date.now()}`, name, ...(courseLength ? { courseLength } : {}), active: true }]);
    setNewTypeName('');
    setTypeEditorVisible(false);
    setTypeEditorKind('single');
    setTypeEditorLength('10');
  };
  const deleteSchool = (school: School) => {
    if (school.source === 'organization') return;
    const used = lessons.some(lesson => lesson.school === school.name);
    localizedAlert('Видалити мотошколу?', used ? 'Школа вже є в історії занять. Її буде прибрано з довідника, але старі заняття залишаться без змін.' : 'Цю мотошколу буде видалено.', [
      { text: 'Скасувати', style: 'cancel' },
      { text: 'Видалити', style: 'destructive', onPress: () => {
        setSchools(prev => prev.filter(item => item.id !== school.id));
        if (form.school === school.name) setForm(prev => ({ ...prev, school: '' }));
        if (editingSchoolId === school.id) { setEditingSchoolId(''); setSchoolDraft(''); }
      } },
    ]);
  };
  const deleteLessonType = (type: LessonType) => {
    if (type.organizationId) { localizedAlert('Тип керується вебкабінетом', 'Зміни типів занять мотошколи виконує адміністратор у вебверсії.'); return; }
    const used = lessons.some(lesson => lesson.typeId === type.id || (!lesson.typeId && lesson.type === type.name));
    localizedAlert('Видалити тип заняття?', used ? 'Тип уже використовується в історії. Його буде приховано з довідника, а заняття, номери та прогрес курсів збережуться.' : 'Цей тип заняття буде видалено.', [
      { text: 'Скасувати', style: 'cancel' },
      { text: 'Видалити', style: 'destructive', onPress: () => {
        setLessonTypes(prev => used ? prev.map(item => item.id === type.id ? { ...item, archived: true, active: false } : item) : prev.filter(item => item.id !== type.id));
        if (form.type === type.name) setForm(prev => ({ ...prev, type: '' }));
        if (editingTypeId === type.id) { setEditingTypeId(''); setTypeDraft(''); }
      } },
    ]);
  };
  const saveLessonTypeName = (id: string) => {
    if (lessonTypes.find(item => item.id === id)?.organizationId) { setEditingTypeId(''); setTypeDraft(''); return; }
    const name = typeDraft.trim();
    if (name && !lessonTypes.some(item => item.id !== id && item.name.toLowerCase() === name.toLowerCase())) {
      setLessonTypes(prev => prev.map(item => item.id === id ? { ...item, name } : item));
    }
    setEditingTypeId('');
    setTypeDraft('');
  };

  const applyRestoredBackup = (payload: BackupPayload) => {
    const readJson = <T,>(key: string, fallback: T): T => {
      try {
        const raw = payload[key as keyof BackupPayload];
        return raw === null || raw === undefined ? fallback : JSON.parse(raw) as T;
      } catch { return fallback; }
    };
    const savedLessons = readJson<any[]>(STORAGE_KEY, []);
    setLessons(renumberLocalCourseLessons(Array.isArray(savedLessons) ? savedLessons.map(item => ({
      ...item, status: ['scheduled','completed','no_show','cancelled','needs_confirmation'].includes(item.status) ? item.status : 'scheduled',
    })) : []));
    const rawStudents = payload[STUDENTS_KEY];
    if (rawStudents !== null && rawStudents !== undefined) {
      const savedStudents = readJson<any[]>(STUDENTS_KEY, []);
      setStudents(Array.isArray(savedStudents) ? savedStudents.filter(item => item && typeof item.name === 'string').map(item => ({
        id: String(item.id || normalizeStudentName(item.name)), name: item.name,
        phone: typeof item.phone === 'string' ? item.phone : '', telegram: typeof item.telegram === 'string' ? item.telegram : '',
      })) : []);
    } else {
      const migrated = new Map<string, Student>();
      (Array.isArray(savedLessons) ? savedLessons : []).forEach(lesson => {
        const name = typeof lesson.student === 'string' ? lesson.student.trim().replace(/\\s+/g, ' ') : '';
        const id = normalizeStudentName(name);
        if (id && !migrated.has(id)) migrated.set(id, { id, name, phone: typeof lesson.studentPhone === 'string' ? lesson.studentPhone : '' });
        else if (id && lesson.studentPhone && !migrated.get(id)?.phone) migrated.get(id)!.phone = lesson.studentPhone;
      });
      setStudents(Array.from(migrated.values()));
    }
    const savedPayments = readJson<Record<string, Partial<CoursePayment>>>(COURSE_PAYMENTS_KEY, {});
    const normalizedPayments: Record<string, CoursePayment> = {};
    if (savedPayments && typeof savedPayments === 'object' && !Array.isArray(savedPayments)) {
      Object.entries(savedPayments).forEach(([id, item]) => {
        normalizedPayments[id] = { paidLessons: Math.max(0, Math.floor(Number(item?.paidLessons) || 0)), closed: item?.closed === true };
      });
    }
    setCoursePayments(normalizedPayments);
    setSchools(readJson<School[]>(SCHOOLS_KEY, []));
    setLessonTypes(readJson<LessonType[]>(LESSON_TYPES_KEY, []));
    setCourseTemplates(readJson<CourseTemplateCache[]>(COURSE_TEMPLATES_KEY, []));
    setClearedSchoolCatalogs(readJson<string[]>(CLEARED_SCHOOL_CATALOGS_KEY, []));
    const theme = payload['moto-instructor-theme-v1'];
    if (theme === 'light' || theme === 'dark' || theme === 'system') setThemeMode(theme);
    const slotStep = Number(payload['moto-instructor-personal-slot-step-v1']);
    setPersonalSlotStep([0,15,30,60].includes(slotStep) ? slotStep : 0);
    const range = readJson<{start?:number;end?:number}>('moto-instructor-personal-display-range-v1', {start:7,end:20});
    setPersonalDisplayStartHour(Number.isInteger(range.start) && range.start! >= 0 && range.start! <= 7 ? range.start! : 7);
    setPersonalDisplayEndHour(Number.isInteger(range.end) && range.end! >= 20 && range.end! <= 24 ? range.end! : 20);
    const language = payload['moto-instructor-ui-language-v1'];
    if (language === 'uk' || language === 'en' || language === 'ru') { setUiLanguage(language); setLocale(language); }
    setStorageReady(true); setStudentsReady(true); setCoursePaymentsReady(true);
    setDirectoriesReady(true); setClearedCatalogsReady(true); setPersonalSlotStepReady(true);
    setPersonalDisplayRangeReady(true); setUiLanguageReady(true);
    setSyncQueue([]); setGoogleEventIds({}); setSyncQueueReady(true);
    setCatalogRefreshKey(value => value + 1);
  };

  return (
    <GestureHandlerRootView style={{flex:1}}>
    <LocalBackupBootstrap />
    <SafeAreaView style={[styles.safe, {backgroundColor:palette.page}]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={palette.page} />
      <View style={styles.page}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logo}><Image source={require("./assets/logo_1024.png")} style={styles.logoImage} resizeMode="contain" /></View>
          </View>
          <View style={styles.headerActions}>
            {Platform.OS !== 'web' ? <Pressable accessibilityRole="button" accessibilityLabel={t('Обліковий запис і підключення')} style={[styles.googleHeaderButton,{backgroundColor:palette.panel,borderColor:palette.border}]} onPress={() => setCalendarModalVisible(true)} disabled={googleBusy}>
              {googleBusy || googleState === 'checking' ? <ActivityIndicator size="small" color="#176B55" /> : <><Text style={styles.googleHeaderIcon}>G</Text><View style={[styles.googleStatusDot,{backgroundColor:googleState === 'connected' ? '#0F9D78' : googleState === 'error' ? '#D97706' : '#A0AAB7'}]} /></>}
            </Pressable> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={t(`Тема: ${themeLabel}. Натисніть, щоб змінити`)} style={[styles.themeButton,{backgroundColor:palette.button,borderColor:palette.border}]} onPress={cycleTheme}><Text style={[styles.themeButtonText,{color:palette.text}]}>{isDark ? "☾" : "☀"}</Text></Pressable>
            {canCreateLocalLessons ? <Pressable accessibilityRole="button" accessibilityLabel={t('Додати заняття')} style={{width:42,height:42,borderRadius:11,backgroundColor:'#176B55',alignItems:'center',justifyContent:'center'}} onPress={openNextAvailableLesson}><Text style={{color:'#fff',fontSize:30,fontWeight:'900',lineHeight:34}}>+</Text></Pressable> : null}
          </View>
        </View>
        {(voiceStarting || voiceRecognizing) ? <View accessibilityLiveRegion="polite" style={[styles.homeVoiceStatus,{backgroundColor:isDark?'#18372F':'#EAF5F0',borderColor:'#9CCDB8'}]}>
          <Text style={[styles.homeVoiceStatusTitle,{color:'#176B55'}]}>{voiceRecognizing?'Слухаю…':'Запускаю розпізнавання…'}</Text>
          <Text style={[styles.homeVoiceStatusText,{color:palette.text}]}>{voiceRecognizing?'Говори зараз, описуючи заняття. Після розпізнавання відкриється форма для перевірки.':'Зачекай сигналу запуску мікрофона.'}</Text>
        </View> : null}

        {Platform.OS !== 'web' && activeTab === 'home' ? (
          <ScrollView style={styles.homeDashboard} contentContainerStyle={styles.homeDashboardContent} showsVerticalScrollIndicator={false}>
            <View style={[styles.homeGreeting,{backgroundColor:palette.panel,borderColor:palette.border}]}>
              <Text style={[styles.homeEyebrow,{color:palette.muted}]}>{selectedDate.toLocaleDateString(getLocale(),{weekday:'long',day:'numeric',month:'long'})}</Text>
              <Text style={[styles.homeTitle,{color:palette.text}]}>Твій робочий день</Text>
              <Text style={[styles.homeSubtitle,{color:palette.muted}]}>Занять на цю дату: {dayLessons.length} · Проведено: {dayLessons.filter(item => item.status === 'completed').length}</Text>
              <View style={styles.homeQuickActions}>
                {canCreateLocalLessons ? <Pressable onPress={openNextAvailableLesson} style={styles.homePrimaryAction}><Text style={styles.homePrimaryActionText}>＋ Додати заняття</Text></Pressable> : null}
                <Pressable onPress={() => setActiveTab('schedule')} style={[styles.homeSecondaryAction,{borderColor:palette.border,backgroundColor:palette.button}]}><Text style={[styles.homeSecondaryActionText,{color:palette.text}]}>Відкрити розклад</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Відкрити календар завантаження на місяць" onPress={() => { setWorkloadMonth(new Date(new Date().getFullYear(),new Date().getMonth(),1)); setWorkloadCalendarVisible(true); }} style={[styles.homeSecondaryAction,{borderColor:palette.border,backgroundColor:palette.button,width:42,paddingHorizontal:0,alignItems:'center',justifyContent:'center'}]}><Text style={{fontSize:19,lineHeight:20,fontWeight:'900',color:palette.text}}>▦</Text></Pressable>
              </View>
            </View>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Відкрити демо вебверсії MotoInstructor"
              onPress={() => Linking.openURL('https://motoinstructor.app/demo')}
              style={[styles.homeDemoLink,{backgroundColor:palette.panel,borderColor:palette.border}]}
            >
              <View style={styles.homeDemoIcon}><Text style={styles.homeDemoIconText}>↗</Text></View>
              <View style={styles.homeDemoCopy}>
                <Text style={[styles.homeDemoTitle,{color:palette.text}]}>Демо вебверсії</Text>
                <Text style={[styles.homeDemoSubtitle,{color:palette.muted}]}>Відкрити MotoInstructor у браузері</Text>
              </View>
              <Text style={[styles.homeDemoArrow,{color:palette.muted}]}>›</Text>
            </Pressable>
            <View style={styles.homeMetricRow}>
              <View style={[styles.homeMetric,{backgroundColor:palette.panel,borderColor:palette.border}]}>
                <Text style={[styles.homeMetricLabel,{color:palette.muted}]}>ЗАПЛАНОВАНО</Text>
                <Text style={[styles.homeMetricValue,{color:palette.text}]}>{dayLessons.filter(item => !['completed','cancelled','no_show'].includes(item.status || 'scheduled')).length}</Text>
              </View>
              <View style={[styles.homeMetric,{backgroundColor:palette.panel,borderColor:palette.border}]}>
                <Text style={[styles.homeMetricLabel,{color:palette.muted}]}>ДОХІД ЗА МІСЯЦЬ</Text>
                <Text style={[styles.homeMetricValue,{color:'#0F9D78'}]}>{money(String(monthIncome))} ₴</Text>
              </View>
            </View>
            <View style={[styles.homeUpcoming,{backgroundColor:palette.panel,borderColor:palette.border}]}>
              <View style={styles.homeSectionHeading}>
                <Text style={[styles.homeSectionTitle,{color:palette.text}]}>Заняття на день</Text>
                <Pressable onPress={() => setActiveTab('schedule')}><Text style={styles.homeLink}>Увесь розклад →</Text></Pressable>
              </View>
              {dayLessons.length ? dayLessons.slice().sort((a,b) => a.time.localeCompare(b.time)).slice(0,5).map(item => (
                <Pressable key={item.id} onPress={() => item.isServer ? openRemoteEdit(item) : openEdit(item)} style={[styles.homeLessonRow,{borderTopColor:palette.border}]}>
                  <View style={[styles.homeLessonTime,{backgroundColor:palette.button}]}><Text style={[styles.homeLessonTimeText,{color:palette.text}]}>{item.time}</Text></View>
                  <View style={{flex:1,minWidth:0}}>
                    <Text numberOfLines={1} style={[styles.homeLessonStudent,{color:palette.text}]}>{item.student}</Text>
                    <Text numberOfLines={1} style={[styles.homeLessonMeta,{color:palette.muted}]}>{item.type} · {item.duration} хв</Text>
                  </View>
                  <View style={[styles.homeLessonDot,{backgroundColor:item.color || '#176B55'}]} />
                </Pressable>
              )) : <Text style={[styles.homeEmpty,{color:palette.muted}]}>На цю дату занять поки немає. Можна запланувати перше.</Text>}
            </View>
          </ScrollView>
        ) : null}

        <View style={[styles.datePanel,{backgroundColor:palette.panel,borderColor:palette.border,display:activeTab === 'schedule' || Platform.OS === 'web' ? 'flex' : 'none'}]}>
          <View style={styles.dateControls}>
            <Pressable style={[styles.arrowButton,{backgroundColor:palette.button}]} onPress={() => changeDay(-1)}><Text style={[styles.arrowText,{color:palette.text}]}>‹</Text></Pressable>
            <Pressable style={styles.dateTextWrap} onPress={openDatePicker} accessibilityRole="button" accessibilityLabel={t('Відкрити календар вибору дати')}><Text style={[styles.dateTitle,{color:palette.text}]}>{prettyDate(selectedDate)}  ▦</Text><Text style={[styles.dateSubtitle,{color:palette.muted}]}>Заплановано: {dayLessons.length} · Обрати дату</Text></Pressable>
            <Pressable style={styles.arrowButton} onPress={() => changeDay(1)}><Text style={styles.arrowText}>›</Text></Pressable>
            <Pressable style={[styles.todayButton,{borderColor:palette.border}]} onPress={() => setSelectedDate(new Date())}><Text style={[styles.todayText,{color:palette.text}]}>{t('Сьогодні')}</Text></Pressable>
          </View>
          <View style={[styles.monthStats,{borderTopColor:palette.border}]}>
            <View style={styles.monthHeading}>
              <Text style={[styles.monthTitle,{color:palette.text}]}>МІСЯЦЬ · {selectedDate.toLocaleDateString(getLocale(),{month:'long',year:'numeric'})}</Text>
              <Text style={[styles.monthCounts,{color:palette.muted}]}>Проведено: {monthCompleted} · Заплановано: {monthPlanned}</Text>
            </View>
            <View style={styles.monthValues}>
              <View style={styles.stat}><Text style={styles.statLabel}>ДОХІД</Text><Text style={[styles.monthValue,{color:palette.text}]}>{money(String(monthIncome))} ₴</Text></View>
              <View style={styles.stat}><Text style={styles.statLabel}>ВИТРАТИ</Text><Text style={[styles.monthValue,{color:palette.text}]}>{money(String(monthCosts))} ₴</Text></View>
              <View style={styles.stat}><Text style={styles.statLabel}>ЧИСТИЙ ДОХІД</Text><Text style={[styles.monthValue,{color:'#0F9D78'}]}>{money(String(monthIncome-monthCosts))} ₴</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Історія оплат')} onPress={() => setPaymentHistoryVisible(true)} style={{width:38,height:36,borderRadius:10,borderWidth:1,borderColor:palette.border,backgroundColor:palette.button,alignItems:'center',justifyContent:'center',marginLeft:2}}>
                <Text style={{fontSize:18,fontWeight:'900',color:palette.text}}>₴</Text>
                <Text style={{fontSize:8,fontWeight:'800',color:palette.muted,marginTop:-2}}>{monthPayments.length}</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <Modal visible={paymentHistoryVisible} transparent animationType="fade" onRequestClose={() => setPaymentHistoryVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.settingsModalCard,{backgroundColor:palette.panel,maxHeight:'85%'}]}>
              <View style={styles.modalHeader}>
                <View style={{flex:1}}>
                  <Text style={styles.modalEyebrow}>ФІНАНСИ</Text>
                  <Text style={[styles.modalTitle,{color:palette.text}]}>Історія оплат</Text>
                  <Text style={{fontSize:11,color:palette.muted,marginTop:3,textTransform:'capitalize'}}>{selectedDate.toLocaleDateString(getLocale(),{month:'long',year:'numeric'})}</Text>
                </View>
                <Pressable onPress={() => setPaymentHistoryVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                {monthPayments.length === 0 ? (
                  <Text style={{fontSize:13,color:palette.muted,textAlign:'center',paddingVertical:28}}>За цей місяць оплат поки немає.</Text>
                ) : monthPayments.map(item => {
                  const amount = Number(item.receivedAmount || item.price || 0);
                  return <View key={item.id} style={{paddingVertical:12,borderBottomWidth:1,borderBottomColor:palette.border,flexDirection:'row',alignItems:'center',gap:10}}>
                    <View style={{flex:1,minWidth:0}}>
                      <Text style={{fontSize:13,fontWeight:'900',color:palette.text}}>{item.student}</Text>
                      <Text style={{fontSize:11,color:palette.muted,marginTop:3}}>{new Date(item.date + 'T12:00:00').toLocaleDateString(getLocale(),{day:'numeric',month:'short',year:'numeric'})} · {item.time} · {item.type}</Text>
                    </View>
                    <Text style={{fontSize:13,fontWeight:'900',color:amount>0?'#0F9D78':palette.muted,textAlign:'right'}}>{amount>0?money(String(amount))+' ₴':'Суму не вказано'}</Text>
                  </View>;
                })}
              </ScrollView>
              <View style={{paddingTop:12,borderTopWidth:1,borderTopColor:palette.border,marginTop:8}}>
                <Text style={{fontSize:12,fontWeight:'800',color:palette.text}}>Разом за місяць: {money(String(monthIncome))} ₴</Text>
              </View>
            </View>
          </View>
        </Modal>

        <Modal visible={workloadCalendarVisible} animationType="slide" onRequestClose={() => setWorkloadCalendarVisible(false)}>
          <SafeAreaView style={{flex:1,backgroundColor:palette.page}}>
            <View style={{flex:1,paddingHorizontal:14,paddingTop:10}}>
              <View style={styles.modalHeader}>
                <View><Text style={styles.modalEyebrow}>ПЛАНУВАННЯ</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Завантаження місяця</Text></View>
                <Pressable accessibilityRole="button" accessibilityLabel="Закрити календар" onPress={() => setWorkloadCalendarVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
              </View>
              <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12}}>
                <Pressable accessibilityRole="button" accessibilityLabel="Попередній місяць" onPress={() => setWorkloadMonth(month => new Date(month.getFullYear(),month.getMonth()-1,1))} style={[styles.arrowButton,{backgroundColor:palette.button}]}><Text style={[styles.arrowText,{color:palette.text}]}>‹</Text></Pressable>
                <Text style={{fontSize:16,fontWeight:'900',color:palette.text,textTransform:'capitalize'}}>{workloadMonth.toLocaleDateString(getLocale(),{month:'long',year:'numeric'})}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Наступний місяць" onPress={() => setWorkloadMonth(month => new Date(month.getFullYear(),month.getMonth()+1,1))} style={[styles.arrowButton,{backgroundColor:palette.button}]}><Text style={[styles.arrowText,{color:palette.text}]}>›</Text></Pressable>
              </View>
              <View style={{flexDirection:'row',marginBottom:5}}>
                {['Пн','Вт','Ср','Чт','Пт','Сб','Нд'].map(day => <Text key={day} style={{width:'14.2857%',textAlign:'center',fontSize:10,fontWeight:'800',color:palette.muted,paddingVertical:5}}>{day}</Text>)}
              </View>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:20}}>
                <View style={{flexDirection:'row',flexWrap:'wrap'}}>
                  {Array.from({length:Math.ceil(((new Date(workloadMonth.getFullYear(),workloadMonth.getMonth(),1).getDay()+6)%7+new Date(workloadMonth.getFullYear(),workloadMonth.getMonth()+1,0).getDate())/7)*7},(_,index) => {
                    const offset=(new Date(workloadMonth.getFullYear(),workloadMonth.getMonth(),1).getDay()+6)%7;
                    const dayNumber=index-offset+1;
                    const daysInMonth=new Date(workloadMonth.getFullYear(),workloadMonth.getMonth()+1,0).getDate();
                    if(dayNumber<1||dayNumber>daysInMonth) return <View key={index} style={{width:'14.2857%',padding:2, minHeight:78}} />;
                    const dayDate=new Date(workloadMonth.getFullYear(),workloadMonth.getMonth(),dayNumber);
                    const key=dateKey(dayDate);
                    const isToday=key===dateKey(new Date());
                    const hourSlots=Array.from({length:Math.max(0,personalDisplayEndHour-personalDisplayStartHour)},(_,slotIndex)=>{
                      const hour=personalDisplayStartHour+slotIndex;
                      const matching=calendarLessons.filter(item=>{
                        if(item.date!==key || !['scheduled','completed'].includes(item.status || 'scheduled')) return false;
                        const start=minutesOf(item.time), end=start+Math.max(1,item.duration);
                        return start<hour*60+60 && end>hour*60;
                      }).sort((a,b)=>minutesOf(a.time)-minutesOf(b.time));
                      const lesson=matching[0];
                      if(!lesson) return {hour,color:palette.border || '#D8DCE5'};
                      const completed=lesson.status==='completed';
                      return {hour,color:completed?(lesson.paymentReceived?'#16A36A':'#B42318'):(lesson.paymentReceived?'#2563EB':'#D97706')};
                    });
                    return <Pressable key={index} accessibilityRole="button" accessibilityLabel={dayDate.toLocaleDateString(getLocale(),{day:'numeric',month:'long'})+', '+hourSlots.filter(slot=>slot.color!==(palette.border || '#D8DCE5')).length+' зайнятих годин'} onPress={() => {setSelectedDate(dayDate);setWorkloadCalendarVisible(false);setActiveTab('schedule');}} style={{width:'14.2857%',padding:2,minHeight:78}}>
                      <View style={{flex:1,minHeight:74,borderWidth:isToday?1.5:1,borderColor:isToday?'#176B55':palette.border,borderRadius:10,padding:5,backgroundColor:palette.panel}}>
                        <Text style={{fontSize:12,fontWeight:isToday?'900':'700',color:palette.text,marginBottom:5}}>{dayNumber}</Text>
                        <View style={{flexDirection:'row',flexWrap:'wrap',gap:2}}>
                          {hourSlots.map(slot=><View key={slot.hour} style={{width:'22%',height:6,borderRadius:2,backgroundColor:slot.color}} />)}
                        </View>
                      </View>
                    </Pressable>;
                  })}
                </View>
              </ScrollView>
              <View style={{borderTopWidth:1,borderTopColor:palette.border,paddingTop:10,paddingBottom:8}}>
                <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
                  {([{color:'#2563EB',label:'Заплановано й оплачено'},{color:'#D97706',label:'Заплановано, не оплачено'},{color:'#16A36A',label:'Проведено й оплачено'},{color:'#B42318',label:'Проведено, не оплачено'}]).map(item=><View key={item.label} style={{flexDirection:'row',alignItems:'center',gap:5,width:'47%'}}><View style={{width:9,height:9,borderRadius:2,backgroundColor:item.color}}/><Text style={{fontSize:9,color:palette.text,flexShrink:1}}>{item.label}</Text></View>)}
                  <View style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:9,height:9,borderRadius:2,backgroundColor:palette.border}}/><Text style={{fontSize:9,color:palette.muted}}>Вільна година</Text></View>
                </View>
                <Text style={{fontSize:9,color:palette.muted,marginTop:7}}>Кожен квадратик — одна робоча година ({pad(personalDisplayStartHour)}:00–{pad(personalDisplayEndHour)}:00). Натисніть день, щоб відкрити його розклад.</Text>
              </View>
            </View>
          </SafeAreaView>
        </Modal>

        <Modal visible={datePickerVisible} transparent animationType="fade" onRequestClose={() => setDatePickerVisible(false)}>
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard,{backgroundColor:palette.panel,maxWidth:380}]}>
              <View style={styles.modalHeader}>
                <View><Text style={styles.modalEyebrow}>КАЛЕНДАР</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Оберіть дату</Text></View>
                <Pressable onPress={() => setDatePickerVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
              </View>
              <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:14}}>
                <Pressable accessibilityRole="button" accessibilityLabel={t('Попередній місяць')} onPress={() => changeCalendarMonth(-1)} style={[styles.arrowButton,{backgroundColor:palette.button}]}><Text style={[styles.arrowText,{color:palette.text}]}>‹</Text></Pressable>
                <Text style={{fontSize:16,fontWeight:'900',color:palette.text,textTransform:'capitalize'}}>{calendarMonth.toLocaleDateString(getLocale(),{month:'long',year:'numeric'})}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={t('Наступний місяць')} onPress={() => changeCalendarMonth(1)} style={[styles.arrowButton,{backgroundColor:palette.button}]}><Text style={[styles.arrowText,{color:palette.text}]}>›</Text></Pressable>
              </View>
              <View style={{flexDirection:'row',marginBottom:6}}>
                {['Пн','Вт','Ср','Чт','Пт','Сб','Нд'].map(day => <Text key={day} style={{width:'14.2857%',textAlign:'center',fontSize:11,fontWeight:'800',color:palette.muted,paddingVertical:7}}>{day}</Text>)}
              </View>
              <View style={{flexDirection:'row',flexWrap:'wrap'}}>
                {Array.from({length:42},(_,index) => {
                  const firstDayOffset=(new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),1).getDay()+6)%7;
                  const dayNumber=index-firstDayOffset+1;
                  const daysInMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,0).getDate();
                  if(dayNumber<1||dayNumber>daysInMonth) return <View key={index} style={{width:'14.2857%',height:43}} />;
                  const date=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth(),dayNumber);
                  const selected=dateKey(date)===dateKey(selectedDate);
                  const today=dateKey(date)===dateKey(new Date());
                  const dayKey=dateKey(date);
                  const hasLocalLessons=calendarLessons.some(item=>item.date===dayKey && item.schoolSource!=='organization' && !item.isServer && !item.organizationId);
                  const hasOrganizationLessons=calendarLessons.some(item=>item.date===dayKey && (item.schoolSource==='organization' || item.isServer || !!item.organizationId));
                  return <Pressable key={index} accessibilityRole="button" accessibilityLabel={date.toLocaleDateString(getLocale())} onPress={() => { setSelectedDate(date); setDatePickerVisible(false); }} style={{width:'14.2857%',height:43,alignItems:'center',justifyContent:'center'}}>
                    <View style={{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center',backgroundColor:selected?'#176B55':'transparent',borderWidth:today&&!selected?1.5:0,borderColor:'#176B55'}}>
                      <Text style={{fontSize:13,fontWeight:selected||today?'900':'500',color:selected?'#FFFFFF':palette.text}}>{dayNumber}</Text>
                    </View>
                    <View style={{position:'absolute',bottom:1,flexDirection:'row',alignItems:'center',gap:3}}>
                      {hasLocalLessons?<View style={{width:4,height:4,borderRadius:2,backgroundColor:selected?'#FFFFFF':'#16A36A'}}/>:null}
                      {hasOrganizationLessons?<View style={{width:4,height:4,borderRadius:2,backgroundColor:selected?'#B9D8FF':'#2563EB'}}/>:null}
                    </View>
                  </Pressable>;
                })}
              </View>
              <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:12,gap:8}}>
                <Pressable onPress={() => { const today=new Date(); setSelectedDate(today); setCalendarMonth(new Date(today.getFullYear(),today.getMonth(),1)); setDatePickerVisible(false); }} style={[styles.historyActionButton,{borderColor:palette.border,backgroundColor:palette.button}]}><Text style={{fontSize:12,fontWeight:'800',color:palette.text}}>{t('Сьогодні')}</Text></Pressable>
                <View style={{flexDirection:'row',alignItems:'center',gap:9}}><View style={{flexDirection:'row',alignItems:'center',gap:3}}><View style={{width:5,height:5,borderRadius:3,backgroundColor:'#16A36A'}}/><Text style={{fontSize:9,color:palette.muted}}>Власні</Text></View><View style={{flexDirection:'row',alignItems:'center',gap:3}}><View style={{width:5,height:5,borderRadius:3,backgroundColor:'#2563EB'}}/><Text style={{fontSize:9,color:palette.muted}}>Приєднані</Text></View></View>
              </View>
            </View>
          </View>
        </Modal>

        {(activeTab === 'schedule' || Platform.OS === 'web') ? (
          <>
        <View style={styles.calendarHeader}><Text style={[styles.sectionTitle,{color:palette.text}]}>Графік дня</Text><Text style={[styles.hint,{color:palette.muted}]}>Натисніть на заняття для деталей</Text></View>
        <Animated.View {...daySwipePan.panHandlers} style={[styles.calendarShell,{backgroundColor:palette.panel,borderColor:palette.border,transform:[{translateX:swipeX}]}]}>
          <ScrollView style={styles.timelineScroll} scrollEnabled={!lessonDragging} contentContainerStyle={{height:(timelineEndHour-timelineStartHour)*HOUR_HEIGHT+18}} showsVerticalScrollIndicator>
            {Array.from({length:(timelineEndHour-timelineStartHour)*4}, (_,i) => {
              const hour=timelineStartHour+Math.floor(i/4);
              const minute=(i%4)*15;
              const slotTime=`${pad(hour)}:${pad(minute)}`;
              return <Pressable key={slotTime} style={[styles.hourRow,{top:i*(HOUR_HEIGHT/4),height:HOUR_HEIGHT/4}]} onPress={() => openNew(snapCalendarTapTime(slotTime, personalSlotStep))}>
                <Text style={[styles.hourLabel,{color:palette.muted}]}>{minute===0 ? `${pad(hour)}:00` : ''}</Text><View style={[styles.hourLine,{borderTopColor:minute!==0 ? palette.slot : palette.line}]} />
              </Pressable>;
            })}
            {dayLessons.map(lesson => {
              const offset=minutesOf(lesson.time)-timelineStartHour*60;
              const top=offset/60*HOUR_HEIGHT;
              const height=Math.max(42, lesson.duration/60*HOUR_HEIGHT-5);
              // Keep legacy lessons outside working hours visible at the nearest timeline edge so they can be edited.
              const displayTop=Math.max(0, Math.min(top, (timelineEndHour-timelineStartHour)*HOUR_HEIGHT-height));
              return <DraggableLessonCard key={lesson.id} lesson={{...lesson,color:lesson.isServer ? lesson.color : getSchoolColor(lesson.school, lesson.color)}} lessonTypes={lessonTypes} numberLabel={numberedLessons[lesson.id]} onStudentPress={openStudentCard} top={displayTop} height={height} textColor={palette.text} mutedColor={palette.muted} laneIndex={dayLessonLanes[lesson.id]?.lane || 0} laneCount={dayLessonLanes[lesson.id]?.count || 1} onOpen={() => lesson.isServer ? openRemoteEdit(lesson) : openEdit(lesson)} onDragStateChange={setLessonDragging} onMove={newTime => {
                const newStart = minutesOf(newTime);
                const newEnd = newStart + lesson.duration;
                if (lesson.isServer ? (newStart < HOUR_START*60 || newEnd > HOUR_END*60) : (newStart < 0 || newEnd > 24*60)) {
                  localizedAlert('Поза доступним часом', lesson.isServer ? 'Шкільне заняття можна переміщувати лише в межах 07:00–22:00.' : 'Особисте заняття має повністю розміщуватися в межах однієї доби.');
                  return;
                }
                if (lesson.isServer) {
                  if (!mobileSession || !lesson.organizationId || !lesson.serverLessonId) {
                    localizedAlert('Не вдалося зберегти заняття', 'Не знайдено зв’язок заняття з мотошколою.');
                    return;
                  }
                  const [year, month, day] = lesson.date.split('-').map(Number);
                  const [hour, minute] = newTime.split(':').map(Number);
                  const movedStart = new Date(year, month - 1, day, hour, minute, 0, 0);
                  const movedEnd = new Date(movedStart.getTime() + lesson.duration * 60_000);
                  void updateRemoteLesson(mobileSession, lesson.organizationId, lesson.serverLessonId, { startsAt:movedStart.toISOString(), endsAt:movedEnd.toISOString(), durationMinutes:lesson.duration }).then(updated => {
                    setServerCalendarLessons(previous => previous.map(item => item.id === updated.id ? { ...item, startsAt:updated.startsAt, endsAt:updated.endsAt, durationMinutes:updated.durationMinutes } : item));
                    localizedAlert('Заняття переміщено', 'Новий час збережено на сервері мотошколи.');
                    setSyncTrigger(value => value + 1);
                  }).catch(error => {
                    localizedAlert('Не вдалося перемістити заняття', error instanceof Error ? error.message : 'Перевірте з’єднання та права доступу.');
                  });
                  return;
                }
                const conflicts = findOverlappingLessons(
                  calendarLessons.filter(item => item.date === lesson.date),
                  newTime,
                  lesson.duration,
                  lesson.id,
                );
                if (conflicts.local.length > 0) {
                  const conflict = conflicts.local[0];
                  localizedAlert('Час уже зайнятий', `Перетин із вашим заняттям о ${conflict.time} (${conflict.student}).`);
                  return;
                }
                if (conflicts.remote.length > 0) {
                  const conflict = conflicts.remote[0];
                  localizedAlert('Перетин із заняттям мотошколи', `Перетин із ${conflict.school || 'мотошколою'} о ${conflict.time}. Переміщення збережено, конфлікт лишається видимим у календарі.`);
                }
                const moved = {...lesson, time:newTime};
                const nextLessons = renumberLocalCourseLessons(lessons.map(item => item.id === lesson.id ? moved : item));
                setLessons(nextLessons);
                if (Platform.OS !== 'web') {
                  const affectedLessons = nextLessons.filter(item =>
                    normalizeStudentName(item.student) === normalizeStudentName(lesson.student) &&
                    (item.id === lesson.id || googleEventIds[item.id])
                  );
                  const affectedIds = new Set(affectedLessons.map(item => item.id));
                  setSyncQueue(prev => [
                    ...prev.filter(item => !affectedIds.has(item.lessonId)),
                    ...affectedLessons.map(item => ({
                      lessonId: item.id, operation: 'upsert' as const, lesson: item, eventId: googleEventIds[item.id],
                    })),
                  ]);
                }
              }} />;
            })}
          </ScrollView>
        </Animated.View>
        <View style={styles.footer}><View style={styles.legendDot}/><Text style={styles.footerText}>Колір картки позначає мотошколу</Text><Text style={styles.footerRight}>{serverCalendarError ? 'Помилка синхронізації шкіл' : mobileSession ? 'Єдиний календар: пристрій + школи' : 'Дані зберігаються на цьому пристрої'}</Text></View>
          </>
        ) : null}
        {Platform.OS !== 'web' && (activeTab === 'students' || activeTab === 'more') ? <View style={{flex:1}} /> : null}
        {Platform.OS !== 'web' ? (
          <View style={[styles.bottomNav,{backgroundColor:palette.panel,borderTopColor:palette.border}]}>
            <Pressable accessibilityRole="button" accessibilityState={{selected:activeTab === 'home'}} onPress={() => setActiveTab('home')} style={styles.bottomNavItem}><Text style={[styles.bottomNavIcon,{color:activeTab === 'home'?'#176B55':palette.muted}]}>⌂</Text><Text style={[styles.bottomNavLabel,{color:activeTab === 'home'?'#176B55':palette.muted}]}>Головна</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{selected:activeTab === 'schedule'}} onPress={() => setActiveTab('schedule')} style={styles.bottomNavItem}><Text style={[styles.bottomNavIcon,{color:activeTab === 'schedule'?'#176B55':palette.muted}]}>▦</Text><Text style={[styles.bottomNavLabel,{color:activeTab === 'schedule'?'#176B55':palette.muted}]}>Розклад</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Голосове введення" onPress={() => { setActiveTab('home'); if (voiceStarting || voiceRecognizing) stopVoiceRecognition(); else if (canCreateLocalLessons) void startVoiceRecognition(); }} style={styles.bottomNavVoiceWrap}><View style={[styles.bottomNavVoice,{backgroundColor:voiceRecognizing?'#B42318':'#176B55'}]}><Text style={styles.bottomNavVoiceIcon}>{voiceRecognizing?'■':voiceStarting?'×':'🎙'}</Text></View><Text style={[styles.bottomNavLabel,{color:voiceRecognizing?'#B42318':'#176B55'}]}>Голос</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{selected:activeTab === 'students'}} onPress={() => { setActiveTab('students'); setStudentsListVisible(true); }} style={styles.bottomNavItem}><Text style={[styles.bottomNavIcon,{color:activeTab === 'students'?'#176B55':palette.muted}]}>♙</Text><Text style={[styles.bottomNavLabel,{color:activeTab === 'students'?'#176B55':palette.muted}]}>Учні</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{selected:activeTab === 'more'}} onPress={() => { setActiveTab('more'); setMoreMenuVisible(true); }} style={styles.bottomNavItem}><Text style={[styles.bottomNavIcon,{color:activeTab === 'more'?'#176B55':palette.muted}]}>•••</Text><Text style={[styles.bottomNavLabel,{color:activeTab === 'more'?'#176B55':palette.muted}]}>Ще</Text></Pressable>
          </View>
        ) : null}
      </View>

      <Modal visible={studentsListVisible} transparent animationType="fade" onRequestClose={() => { setStudentsListVisible(false); setActiveTab('home'); }}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.settingsModalCard,{backgroundColor:palette.panel,maxHeight:'85%'}]}>
            <View style={styles.modalHeader}>
              <View style={{flex:1}}><Text style={styles.modalEyebrow}>ДОВІДНИК</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Учні ({students.length})</Text></View>
              <Pressable onPress={() => { setStudentsListVisible(false); setActiveTab('home'); }}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {students.slice().sort((a,b)=>a.name.localeCompare(b.name,getLocale())).map(student => {
                const cycles=getCourseCycles(lessons,lessonTypes,student.name).map(course=>({...course,paidLessons:Math.min(course.length,Math.max(0,coursePayments[course.id]?.paidLessons??0)),closed:coursePayments[course.id]?.closed===true}));
                const active=cycles.filter(course=>!course.closed);
                const oneOffLessons=lessons.filter(item=>normalizeStudentName(item.student)===normalizeStudentName(student.name)&&!getLessonTypeForLesson(item,lessonTypes)?.courseLength&&getLessonTypeForLesson(item,lessonTypes)?.id!=='trial'&&item.type!=='Пробне заняття'&&!['cancelled','no_show'].includes(item.status||'scheduled')).sort((a,b)=>(a.date+' '+a.time).localeCompare(b.date+' '+b.time));
                const getStatusColor=(item:Lesson,paidInAdvance=false)=>item.status==='completed'?(item.paymentReceived===true?'#16A36A':'#B42318'):item.status==='cancelled'?palette.muted:item.status==='no_show'?'#B42318':item.status==='needs_confirmation'?'#D97706':(paidInAdvance||item.paymentReceived===true)?'#2563EB':'#D97706';
                return <View key={student.id} style={{paddingVertical:12,borderBottomWidth:1,borderBottomColor:palette.border}}>
                  <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
                    <Pressable onPress={()=>openStudentLessonForm(student)} style={{flex:1,minWidth:0}}>
                      <Text style={{fontSize:14,fontWeight:'900',color:palette.text}}>{student.name}</Text>
                      <Text style={{fontSize:10,color:palette.muted,marginTop:2}}>{student.phone||'Телефон не вказано'}</Text>
                      {student.telegram ? <Text style={{fontSize:10,color:'#176B55',marginTop:2}}>Telegram: @{student.telegram.replace(/^@+/, '')}</Text> : null}
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('Редагувати учня')} onPress={()=>openStudentEditor(student)} style={{width:38,height:38,borderWidth:1,borderColor:palette.border,borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:palette.button}}>
                      <Text style={{fontSize:18,color:palette.text}}>✎</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('Видалити учня')} onPress={()=>confirmDeleteStudent(student)} style={{width:38,height:38,borderWidth:1,borderColor:'#C2413B',borderRadius:9,alignItems:'center',justifyContent:'center',backgroundColor:isDark?'#3A2424':'#FDECEC'}}>
                      <Text style={{fontSize:17,color:'#C2413B'}}>⌫</Text>
                    </Pressable>
                  </View>
                  <View style={{marginTop:7,gap:7}}>
                    {active.map(course=><View key={course.id} style={{gap:3}}>
                      <Text style={{fontSize:10,color:palette.muted}}>{course.type} · {formatCourseUnits(course.completed)}/{course.length}</Text>
                      <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5}}>
                        {Array.from({length:course.length},(_,dotIndex)=>{
                          let cursor=0;let filled=0;let firstItem:Lesson|undefined;
                          course.validLessons.forEach(item=>{const next=cursor+lessonProgressUnits(item);const overlap=Math.max(0,Math.min(dotIndex+1,next)-Math.max(dotIndex,cursor));if(overlap>0){filled+=overlap;if(!firstItem)firstItem=item;}cursor=next;});
                          const color=firstItem?.status==='completed'?(dotIndex<course.paidLessons?'#16A36A':'#B42318'):dotIndex<course.paidLessons?'#2563EB':firstItem?getStatusColor(firstItem):palette.border;
                          return <View key={dotIndex} accessibilityLabel={`Заняття ${dotIndex+1}: ${color}`} style={{width:13,height:11,borderRadius:6,backgroundColor:palette.border,overflow:'hidden'}}><View style={{height:'100%',width:`${Math.min(100,filled*100)}%`,backgroundColor:color}}/></View>;
                        })}
                      </View>
                    </View>)}
                    {oneOffLessons.length ? <View style={{gap:3}}>
                      <Text style={{fontSize:10,color:palette.muted}}>Разові заняття · {oneOffLessons.length}</Text>
                      <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:5}}>
                        {oneOffLessons.map(item=><View key={item.id} accessibilityLabel={`${getLessonTypeLabel(item,lessonTypes)}: ${item.status||'scheduled'}`} style={{width:13,height:13,borderRadius:7,backgroundColor:getStatusColor(item)}}/>)}
                      </View>
                    </View> : null}
                    {!active.length&&!oneOffLessons.length ? <Text style={{fontSize:10,color:palette.muted}}>{cycles.length?'Активного курсу та разових занять немає':'Курсів і разових занять ще немає'}</Text> : null}
                  </View>
                </View>;
              })}
              {!students.length ? <Text style={{fontSize:12,color:palette.muted,textAlign:'center',paddingVertical:24}}>Список учнів поки порожній. Додайте першого учня кнопкою нижче.</Text> : null}
            </ScrollView>
            <View style={{flexDirection:'row',justifyContent:'flex-end',marginTop:12}}><Pressable style={styles.settingsAddButton} onPress={openNewStudentEditor}><Text style={styles.settingsAddText}>＋ {t('Новий учень')}</Text></Pressable></View>
          </View>
        </View>
      </Modal>

      <Modal visible={studentEditorVisible} transparent animationType="fade" onRequestClose={closeStudentEditor}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard,{backgroundColor:palette.panel,maxWidth:420}]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>ДОВІДНИК</Text><Text style={[styles.modalTitle,{color:palette.text}]}>{studentEditorMode === 'create' ? 'Новий учень' : 'Редагувати учня'}</Text></View>
              <Pressable onPress={closeStudentEditor}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
            </View>
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Ім’я та прізвище</Text>
            <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={studentNameDraft} onChangeText={setStudentNameDraft} placeholder="Ім’я та прізвище" autoCapitalize="words" />
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Телефон</Text>
            <View style={{flexDirection:'row',gap:8,alignItems:'center'}}>
              <Pressable onPress={() => { setPhoneCountryTarget('student'); setPhoneCountrySearch(''); setPhoneCountryPickerVisible(true); }} style={{minHeight:48,paddingHorizontal:10,borderRadius:10,borderWidth:1,borderColor:palette.border,backgroundColor:palette.input,justifyContent:'center',flexDirection:'row',alignItems:'center',gap:6}}>
                <Text style={{color:palette.text,fontSize:14}}>{phoneCountry.flag} +{phoneCountry.code} ▾</Text>
              </Pressable>
              <TextInput style={[styles.input,{flex:1,backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={formatPhone(studentPhoneDraft,phoneCountry).replace(`+${phoneCountry.code} `,'')} onChangeText={value=>setStudentPhoneDraft(formatPhone(value,phoneCountry))} placeholder={phoneCountry.groups.map(n=>'•'.repeat(n)).join(' ')} keyboardType="phone-pad" />
            </View>
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Telegram (нікнейм)</Text>
            <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={studentTelegramDraft} onChangeText={setStudentTelegramDraft} placeholder="@username" autoCapitalize="none" autoCorrect={false} />
            <Text style={{fontSize:10,color:palette.muted,marginTop:6}}>Якщо Telegram нікнейм не вказано, кнопка Telegram використовуватиме номер телефону.</Text>
            <View style={[styles.modalActions,{justifyContent:'flex-end'}]}>
              <Pressable style={[styles.settingsActionButton,{borderColor:palette.border,backgroundColor:palette.button}]} onPress={closeStudentEditor}><Text style={[styles.settingsActionButtonText,{color:palette.text}]}>{t('Скасувати')}</Text></Pressable>
              <Pressable style={styles.saveButton} onPress={saveStudentEdits}><Text style={styles.saveText}>{t(studentEditorMode === 'create' ? 'Додати учня' : 'Зберегти')}</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={studentCardVisible} transparent animationType="fade" onRequestClose={() => { setStudentCardVisible(false); setSelectedServerStudentContext(null); }}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.settingsModalCard,{backgroundColor:palette.panel}]}>
            <View style={styles.modalHeader}>
              <View style={{flex:1}}><Text style={styles.modalEyebrow}>КАРТКА УЧНЯ</Text><Text style={[styles.modalTitle,{color:palette.text}]}>{selectedStudentName}</Text><Text style={{fontSize:13,color:palette.muted,marginTop:4}}>{selectedStudentPhone || "Телефон не вказано"}</Text>{selectedStudentSchool ? <Text style={{fontSize:12,color:palette.muted,marginTop:3}}>{selectedStudentSchool}</Text> : null}</View>
              <Pressable onPress={() => { setStudentCardVisible(false); setSelectedServerStudentContext(null); }}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
            </View>
            <View style={{flexDirection:'row',alignItems:'center',gap:10,marginBottom:12}}>
              {([
                ['call','Зателефонувати'],
                ['viber','Відкрити Viber'],
                ['telegram','Відкрити Telegram'],
              ] as const).map(([action,label]) => <Pressable key={action} accessibilityRole="button" accessibilityLabel={t(label)} disabled={action === 'telegram' ? (!selectedStudentPhone && !selectedStudentTelegram) : !selectedStudentPhone} onPress={() => void runStudentContactAction(action)} style={{flex:1,height:44,borderWidth:1,borderColor:palette.border,borderRadius:10,backgroundColor:palette.button,alignItems:'center',justifyContent:'center',opacity:(action === 'telegram' ? (selectedStudentPhone || selectedStudentTelegram) : selectedStudentPhone)?1:0.4}}>
                <StudentContactIcon action={action} color={palette.text} surface={palette.button} />
              </Pressable>)}
            </View>
            <ScrollView style={{maxHeight:480}} showsVerticalScrollIndicator={false}>
              <Text style={[styles.settingsSectionTitle,{color:palette.text}]}>Навчання</Text>
              {studentCourses.length ? studentCourses.map((course,index) => <View key={index} style={{paddingVertical:12,borderBottomWidth:1,borderBottomColor:palette.border}}>
                <Text style={{fontSize:13,fontWeight:'800',color:palette.text}}>{t(course.type)}</Text>
                {course.isServer
                  ? <Text style={{fontSize:11,color:palette.muted,marginTop:3}}>{formatCourseUnits(course.completed)}/{course.length} навчальних одиниць</Text>
                  : <Text style={{fontSize:11,color:palette.muted,marginTop:3}}>{formatCourseUnits(course.completed)} проведено · {formatCourseUnits(course.planned)} заплановано · {course.paidLessons} оплачено з {course.length}{course.closed ? ' · Курс закрито' : ' · Активний курс'}</Text>}
                {course.isServer ? <Text style={{fontSize:11,color:palette.muted,marginTop:3}}>Заплановано та проведено: {course.planned}/{course.length} одиниць</Text> : null}
                {course.isServer ? <Text style={{fontSize:11,color:palette.muted,marginTop:3}}>Оплачено: {course.paidLessons}/{course.length} · залишилось оплатити: {Math.max(0,course.length-course.paidLessons)}{course.closed ? ' · Курс закрито' : ''}</Text> : null}
                <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:7,marginTop:10}}>
                  {Array.from({length:course.length},(_,dotIndex) => {
                    let cursor = 0;
                    let filled = 0;
                    let firstItem: Lesson | undefined;
                    course.validLessons.forEach(item => {
                      const next = cursor + lessonProgressUnits(item);
                      const overlap = Math.max(0, Math.min(dotIndex + 1, next) - Math.max(dotIndex, cursor));
                      if (overlap > 0) { filled += overlap; if (!firstItem) firstItem = item; }
                      cursor = next;
                    });
                    const dotColor=firstItem?.status==='completed'?(dotIndex<course.paidLessons?'#16A36A':'#B42318'):dotIndex<course.paidLessons?'#2563EB':firstItem?'#D97706':palette.border;
                    return <View key={dotIndex} style={{width:14,height:12,borderRadius:6,backgroundColor:palette.border,overflow:'hidden'}}><View style={{height:'100%',width:`${Math.min(100,filled*100)}%`,backgroundColor:dotColor}} /></View>;
                  })}
                </View>
                <View style={{flexDirection:'row',flexWrap:'wrap',gap:12,marginTop:8}}>
                  <View style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:'#16A36A'}}/><Text style={{fontSize:10,color:palette.muted}}>Проведено й оплачено</Text></View>
                  <View style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:'#B42318'}}/><Text style={{fontSize:10,color:palette.muted}}>Проведено без оплати</Text></View>
                  <View style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:'#2563EB'}}/><Text style={{fontSize:10,color:palette.muted}}>Оплачено наперед</Text></View>
                  <View style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:'#D97706'}}/><Text style={{fontSize:10,color:palette.muted}}>Заплановано без оплати</Text></View>
                </View>
                {!course.closed && !course.isServer ? <View style={{marginTop:10,gap:8}}>
                  <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
                    <Pressable style={[styles.historyActionButton,{borderColor:'#176B55',backgroundColor:isDark?'#18372F':'#EAF5F0'}]} onPress={() => extendCourse(course.id,false)}><Text style={{fontSize:12,fontWeight:'800',color:'#176B55'}}>＋ {t('Додати 1 заняття')}</Text></Pressable>
                    <Pressable style={[styles.historyActionButton,{borderColor:'#176B55',backgroundColor:isDark?'#18372F':'#EAF5F0'}]} onPress={() => extendCourse(course.id,true)}><Text style={{fontSize:12,fontWeight:'800',color:'#176B55'}}>＋ {t('Додати й оплатити')}</Text></Pressable>
                  </View>
                  {editingCoursePaymentId===course.id ? <View style={{gap:7}}>
                    <Text style={{fontSize:11,color:palette.muted}}>{t('Додати оплачені заняття')}</Text>
                    <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
                      <TextInput style={[styles.input,{flex:1,backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={coursePaymentDraft} onChangeText={setCoursePaymentDraft} keyboardType="numeric" placeholder={t('Кількість занять')} />
                      <Pressable style={styles.settingsAddButton} onPress={() => {
                        const amount=Math.floor(Number(coursePaymentDraft));
                        if(!Number.isFinite(amount)||amount<1){localizedAlert('Некоректна кількість','Вкажіть кількість оплачених занять більше нуля.');return;}
                        setCoursePayments(prev=>({...prev,[course.id]:{...prev[course.id],paidLessons:Math.min(course.length,course.paidLessons+amount)}}));
                        setCoursePaymentDraft('');setEditingCoursePaymentId('');
                      }}><Text style={styles.settingsAddText}>{t('Зберегти')}</Text></Pressable>
                    </View>
                    <Pressable onPress={()=>{setEditingCoursePaymentId('');setCoursePaymentDraft('');}}><Text style={{fontSize:11,color:palette.muted}}>{t('Скасувати')}</Text></Pressable>
                  </View> : <Pressable style={[styles.historyActionButton,{borderColor:palette.border,backgroundColor:palette.button,alignSelf:'flex-start'}]} onPress={()=>{setEditingCoursePaymentId(course.id);setCoursePaymentDraft('');}}><Text style={{fontSize:12,fontWeight:'800',color:'#176B55'}}>＋ {t('Додати оплату')}</Text></Pressable>}
                  <Pressable style={[styles.historyActionButton,{borderColor:palette.border,backgroundColor:palette.button,alignSelf:'flex-start'}]} onPress={() => localizedAlert('Закрити курс?','Після закриття можна буде розпочати наступний курс. Історія цього курсу збережеться.',[{text:'Скасувати',style:'cancel'},{text:'Закрити курс',onPress:()=>setCoursePayments(prev=>({...prev,[course.id]:{...prev[course.id],paidLessons:course.paidLessons,closed:true}}))}])}><Text style={{fontSize:11,fontWeight:'800',color:palette.text}}>{t('Закрити курс')}</Text></Pressable>
                </View> : null}
              </View>) : <Text style={{fontSize:12,color:palette.muted,paddingVertical:10}}>Курсів поки немає.</Text>}
              {selectedStudentOneOffLessons.length ? <>
                <Text style={[styles.settingsSectionTitle,{color:palette.text,marginTop:16}]}>Разові заняття</Text>
                <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8,marginTop:10}}>
                  {selectedStudentOneOffLessons.map(item => {
                    const completed=item.status==='completed';
                    const paid=item.paymentReceived===true;
                    const color=completed?(paid?'#16A36A':'#B42318'):(paid?'#2563EB':'#D97706');
                    const statusLabel=completed?(paid?'Проведено й оплачено':'Проведено без оплати'):(paid?'Оплачено наперед':'Заплановано без оплати');
                    return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${t('Разове заняття')}, ${t(statusLabel)}`} onPress={()=>item.isServer?openRemoteEdit(item):openEdit(item)} style={{width:13,height:13,borderRadius:7,backgroundColor:color}} />;
                  })}
                </View>
                <View style={{flexDirection:'row',flexWrap:'wrap',gap:10,marginTop:9}}>
                  {([['#16A36A','Проведено й оплачено'],['#B42318','Проведено без оплати'],['#2563EB','Оплачено наперед'],['#D97706','Заплановано без оплати']] as [string,string][]).map(([color,label])=><View key={label} style={{flexDirection:'row',alignItems:'center',gap:5}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:color}}/><Text style={{fontSize:10,color:palette.muted}}>{label}</Text></View>)}
                </View>
              </> : null}
              <Text style={[styles.settingsSectionTitle,{color:palette.text,marginTop:16}]}>Останні заняття</Text>
              {selectedStudentLessons.slice(-8).reverse().map(item => {
                const completed=item.status==='completed';
                const paid=item.paymentReceived===true;
                const statusColor=item.status==='cancelled'?palette.muted:item.status==='no_show'?'#B42318':item.status==='needs_confirmation'?'#D97706':completed?(paid?'#16A36A':'#B42318'):(paid?'#2563EB':'#D97706');
                const statusLabel=item.status==='completed'?(paid?'Проведено й оплачено':'Проведено без оплати'):item.status==='cancelled'?'Скасовано':item.status==='no_show'?'Не відбулося':item.status==='needs_confirmation'?'Потребує підтвердження':paid?'Оплачено наперед':'Заплановано без оплати';
                return <View key={item.id} style={{paddingVertical:8,borderBottomWidth:1,borderBottomColor:palette.border,flexDirection:'row',alignItems:'flex-start'}}>
                <View style={{flex:1,minWidth:0}}>
                  <Text style={{fontSize:12,fontWeight:'700',color:palette.text}}>{item.date} · {item.time} · {getLessonTypeLabel(item, lessonTypes)}</Text>
                  <Text style={{fontSize:11,fontWeight:'900',color:'#176B55',marginTop:3}}>{numberedLessons[item.id] || 'Разове заняття'}</Text>
                  <Text style={{fontSize:10,color:palette.muted,marginTop:2}}>{item.status==='completed'?'Проведено':item.status==='cancelled'?'Скасовано':item.status==='no_show'?'Не відбулося':item.status==='needs_confirmation'?'Потребує підтвердження':'Заплановано'} · {item.school || 'Без мотошколи'}</Text>
                  {item.isServer
                    ? <Pressable style={[styles.historyActionButton,{borderColor:palette.border,backgroundColor:palette.button,alignSelf:'flex-start',marginTop:9}]} onPress={() => openRemoteEdit(item)}><Text style={{fontSize:12,fontWeight:'800',color:palette.text}}>Змінити час</Text></Pressable>
                    : <View style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:9}}>
                    <Pressable style={[styles.historyActionButton,{borderColor:palette.border,backgroundColor:palette.button}]} onPress={() => copyLesson(item)}><Text style={{fontSize:12,fontWeight:'800',color:'#176B55'}}>{t('Копіювати')}</Text></Pressable>
                    <Pressable style={[styles.historyActionButton,{borderColor:palette.border,backgroundColor:palette.button}]} onPress={() => openEdit(item)}><Text style={{fontSize:12,fontWeight:'800',color:palette.text}}>{t('Редагувати')}</Text></Pressable>
                    <Pressable style={[styles.historyActionButton,{borderColor:palette.border,backgroundColor:palette.button}]} onPress={() => localizedAlert('Видалити заняття?','Цей запис буде видалено з історії учня.',[{text:'Скасувати',style:'cancel'},{text:'Видалити',style:'destructive',onPress:()=>{
                      const nextLessons=renumberLocalCourseLessons(lessons.filter(x=>x.id!==item.id));
                      setLessons(nextLessons);
                      if(Platform.OS!=='web'){
                        const affected=nextLessons.filter(x=>normalizeStudentName(x.student)===normalizeStudentName(item.student)&&googleEventIds[x.id]);
                        const affectedIds=new Set(affected.map(x=>x.id));
                        const eventId=googleEventIds[item.id];
                        setSyncQueue(prev=>[
                          ...prev.filter(x=>x.lessonId!==item.id&&!affectedIds.has(x.lessonId)),
                          {lessonId:item.id,operation:'delete',...(eventId?{eventId}:{})},
                          ...affected.map(x=>({lessonId:x.id,operation:'upsert' as const,lesson:x,eventId:googleEventIds[x.id]})),
                        ]);
                      }
                    }}])}><Text style={{fontSize:12,fontWeight:'800',color:'#C2413B'}}>{t('Видалити')}</Text></Pressable>
                  </View>}
                </View>
                <View accessibilityLabel={t(statusLabel)} style={{alignItems:'flex-end',marginTop:2,marginLeft:9,minWidth:92}}>
                  <View style={{width:22,height:22,borderRadius:4,backgroundColor:statusColor,borderWidth:1,borderColor:'rgba(0,0,0,0.16)'}} />
                  <Text numberOfLines={2} style={{fontSize:9,fontWeight:'800',color:statusColor,textAlign:'right',marginTop:4,maxWidth:104}}>{statusLabel}</Text>
                </View>
              </View>;
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={settingsVisible} transparent animationType="fade" onRequestClose={() => { setSettingsVisible(false); setActiveTab('home'); }}>
        <View style={styles.modalBackdrop}><View style={[styles.settingsModalCard,{backgroundColor:palette.panel}]}>
          <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>ДОВІДНИКИ</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Налаштування</Text></View><Pressable onPress={() => { setSettingsVisible(false); setActiveTab('home'); }}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable></View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[styles.settingsSectionTitle,{color:palette.text}]}>Мова інтерфейсу</Text>
            <View style={styles.directoryChoices}>
              {([{value:'uk',flag:'🇺🇦',code:'UA'},{value:'en',flag:'🇬🇧',code:'EN'},{value:'ru',flag:'🇷🇺',code:'RU'}] as const).map(option => <Pressable key={option.value} onPress={() => setUiLanguage(option.value)} style={[styles.directoryChoice,{flex:1,justifyContent:'center',paddingHorizontal:8,borderColor:uiLanguage===option.value?'#176B55':palette.border,borderWidth:uiLanguage===option.value?2:1,backgroundColor:uiLanguage===option.value?(isDark?'#176B5540':'#DDF3E9'):'transparent'}]}><Text style={{color:palette.text,fontWeight:'800',textAlign:'center'}}>{option.flag}  {option.code}</Text></Pressable>)}
            </View>
            <Text style={[styles.settingsSectionTitle,{color:palette.text}]}>Робоче поле календаря</Text>
            <Text style={{fontSize:11,color:palette.muted,lineHeight:17,marginBottom:9}}>Мінімум 07:00–20:00. Графіки підключених шкіл можуть автоматично розширити календар; власний діапазон можна лише додатково розширювати. Усі заняття поза ним залишаються видимими.</Text>
            <View style={{flexDirection:'row',gap:10,marginBottom:12}}>
              <View style={{flex:1,borderWidth:1,borderColor:palette.border,borderRadius:10,padding:10,backgroundColor:palette.input}}>
                <Text style={{fontSize:10,color:palette.muted,fontWeight:'800'}}>ПОЧАТОК</Text>
                <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:5}}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Розширити початок раніше')} disabled={personalDisplayStartHour===0} onPress={() => setPersonalDisplayStartHour(value => Math.max(0,value-1))} style={{paddingHorizontal:12,paddingVertical:5,opacity:personalDisplayStartHour===0?0.35:1}}><Text style={{fontSize:22,color:palette.text}}>−</Text></Pressable>
                  <Text style={{fontSize:18,fontWeight:'900',color:palette.text}}>{pad(personalDisplayStartHour)}:00</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Повернути початок пізніше')} disabled={personalDisplayStartHour===7} onPress={() => setPersonalDisplayStartHour(value => Math.min(7,value+1))} style={{paddingHorizontal:12,paddingVertical:5,opacity:personalDisplayStartHour===7?0.35:1}}><Text style={{fontSize:22,color:palette.text}}>+</Text></Pressable>
                </View>
              </View>
              <View style={{flex:1,borderWidth:1,borderColor:palette.border,borderRadius:10,padding:10,backgroundColor:palette.input}}>
                <Text style={{fontSize:10,color:palette.muted,fontWeight:'800'}}>ЗАВЕРШЕННЯ</Text>
                <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:5}}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Повернути завершення раніше')} disabled={personalDisplayEndHour===20} onPress={() => setPersonalDisplayEndHour(value => Math.max(20,value-1))} style={{paddingHorizontal:12,paddingVertical:5,opacity:personalDisplayEndHour===20?0.35:1}}><Text style={{fontSize:22,color:palette.text}}>−</Text></Pressable>
                  <Text style={{fontSize:18,fontWeight:'900',color:palette.text}}>{personalDisplayEndHour===24?'24:00':`${pad(personalDisplayEndHour)}:00`}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Розширити завершення пізніше')} disabled={personalDisplayEndHour===24} onPress={() => setPersonalDisplayEndHour(value => Math.min(24,value+1))} style={{paddingHorizontal:12,paddingVertical:5,opacity:personalDisplayEndHour===24?0.35:1}}><Text style={{fontSize:22,color:palette.text}}>+</Text></Pressable>
                </View>
              </View>
            </View>
            <Text style={[styles.settingsSectionTitle,{color:palette.text}]}>Створення занять</Text>
            <Text style={{fontSize:11,color:palette.muted,lineHeight:17,marginBottom:9}}>Застосовується лише до приватних занять. Для занять мотошколи діють погоджені правила школи та інструктора з вебкабінету.</Text>
            <View style={styles.directoryChoices}>
              {([{value:0,label:'Без обмежень'},{value:15,label:'15 хв'},{value:30,label:'30 хв'},{value:60,label:'60 хв'}] as const).map(option => <Pressable key={option.value} onPress={() => setPersonalSlotStep(option.value)} style={[styles.directoryChoice,{flex:1,justifyContent:'center',paddingHorizontal:6,borderColor:personalSlotStep===option.value?'#176B55':palette.border,borderWidth:personalSlotStep===option.value?2:1,backgroundColor:personalSlotStep===option.value?(isDark?'#176B5540':'#DDF3E9'):'transparent'}]}><Text style={{color:palette.text,fontWeight:'800',textAlign:'center',fontSize:11}}>{option.label}</Text></Pressable>)}
            </View>
            <Text style={[styles.settingsSectionTitle,{color:palette.text}]}>Мотошколи</Text>
            <Pressable style={[styles.settingsAddButton,{alignItems:'center',marginBottom:8}]} onPress={() => { setNewSchoolName(''); setSchoolColorDraft(SCHOOL_COLORS[0]); setSchoolEditorVisible(true); }}><Text style={styles.settingsAddText}>＋ {t('Додати мотошколу')}</Text></Pressable>
            {schools.filter(item => item.source === 'manual').map(item => <View key={item.id} style={[styles.settingsItem,{borderColor:palette.border,backgroundColor:palette.input}]}>
              <View style={styles.settingsItemHeader}>
                <View style={{flex:1,minWidth:0,gap:4}}><View style={{flexDirection:'row',alignItems:'center',gap:8}}>
                  <View style={[styles.schoolColorDot,{backgroundColor:item.color}]} />
                  {editingSchoolId === item.id ? <View style={{flex:1,gap:8}}>{item.source === 'manual' ? <TextInput style={[styles.settingsEditInput,{color:palette.text,borderColor:palette.border,backgroundColor:palette.panel,minHeight:42}]} value={schoolDraft} onChangeText={setSchoolDraft} /> : <Text style={[styles.settingsItemName,{color:palette.text}]}>{item.name}</Text>}<View style={{flexDirection:'row',flexWrap:'wrap',gap:9}}>{SCHOOL_COLORS.map(color => <Pressable key={color} accessibilityRole="button" accessibilityLabel={`${t('Колір')} ${color}`} onPress={() => setSchoolColorDraft(color)} style={{width:27,height:27,borderRadius:14,backgroundColor:color,borderWidth:schoolColorDraft===color?3:1,borderColor:schoolColorDraft===color?palette.text:palette.border,alignItems:'center',justifyContent:'center'}}>{schoolColorDraft===color?<Text style={{color:'#fff',fontSize:13,fontWeight:'900'}}>✓</Text>:null}</Pressable>)}</View></View> : <Text style={[styles.settingsItemName,{color:item.active ? palette.text : palette.muted}]}>{item.name}</Text>}
                </View>
                  <View style={styles.settingsItemMeta}><View style={[styles.schoolColorDot,{backgroundColor:item.active?'#16A34A':palette.muted}]} /><Text style={{fontSize:11,color:palette.muted,fontWeight:'600'}}>{item.active ? 'Активна' : 'Неактивна'} · {item.source === 'organization' ? 'Особистий простір' : 'Додана вручну'}</Text></View>
                </View>
              </View>
              <View style={styles.settingsItemDivider} />
              <View style={styles.settingsItemActions}>
                {editingSchoolId === item.id ? <Pressable accessibilityRole="button" style={styles.settingsSaveAction} onPress={() => saveSchoolName(item.id)}><Text style={styles.settingsSaveActionText}>✓  {t('Зберегти')}</Text></Pressable> : <Pressable accessibilityRole="button" style={[styles.settingsActionButton,{borderColor:palette.border,backgroundColor:palette.panel}]} onPress={() => { setEditingSchoolId(item.id); setSchoolDraft(item.name); setSchoolColorDraft(item.color); }}><Text style={[styles.settingsActionButtonText,{color:palette.text}]}>✎  {item.source === 'manual' ? t('Змінити') : 'Змінити колір'}</Text></Pressable>}
                {item.source === 'organization' ? <><Pressable accessibilityRole="button" style={[styles.settingsActionButton,{borderColor:palette.border,backgroundColor:palette.panel}]} onPress={() => refreshSchoolCatalogCache(item)}><Text style={[styles.settingsActionButtonText,{color:palette.text}]}>↻  Оновити довідник</Text></Pressable><Pressable accessibilityRole="button" style={[styles.settingsActionButton,{borderColor:'#C2413B',backgroundColor:isDark?'#3A2424':'#FDECEC'}]} onPress={() => clearSchoolCatalogCache(item)}><Text style={[styles.settingsActionButtonText,{color:'#C2413B'}]}>⌫  Очистити дані</Text></Pressable></> : null}
                {item.source === 'manual' ? <Pressable accessibilityRole="button" style={[styles.settingsActionButton,{borderColor:'#C2413B',backgroundColor:isDark?'#3A2424':'#FDECEC'}]} onPress={() => deleteSchool(item)}><Text style={[styles.settingsActionButtonText,{color:'#C2413B'}]}>⌫  {t('Видалити')}</Text></Pressable> : null}
                <Pressable accessibilityRole="button" style={[styles.settingsActionButton,{backgroundColor:item.active?(isDark?'#3A2424':'#FDECEC'):(isDark?'#18372F':'#EAF5F0'),borderColor:item.active?'#C2413B':'#176B55'}]} onPress={() => setSchools(prev => prev.map(school => school.id === item.id ? { ...school, active: !school.active } : school))}><Text style={[styles.settingsActionButtonText,{color:item.active?'#C2413B':'#176B55'}]}>{item.active ? `⏻  ${t('Вимкнути')}` : `✓  ${t('Увімкнути')}`}</Text></Pressable>
              </View>
            </View>)}
            <Text style={[styles.settingsSectionTitle,{color:palette.text,marginTop:20}]}>Типи занять</Text>
            <Pressable style={[styles.settingsAddButton,{alignItems:'center',marginBottom:8}]} onPress={() => { setNewTypeName(''); setTypeEditorKind('single'); setTypeEditorLength('10'); setTypeEditorVisible(true); }}><Text style={styles.settingsAddText}>＋ {t('Створити тип заняття')}</Text></Pressable>
            {lessonTypes.filter(item => !item.organizationId && !item.archived).length > 0 ? <>
              <Text style={{color:palette.text,fontSize:13,fontWeight:'900',marginTop:8,marginBottom:7}}>Особисті типи занять</Text>
              {lessonTypes.filter(item => !item.organizationId && !item.archived).map(item => renderLessonTypeItem(item, 'personal'))}
            </> : null}
            {lessonTypes.filter(item => !item.archived).length === 0 ? <Text style={[styles.settingsHint,{color:palette.muted}]}>Довідник поки порожній. Створіть перший тип заняття кнопкою вище.</Text> : null}
            <Text style={[styles.settingsHint,{color:palette.muted}]}>Неактивні довідники залишаються в історії старих занять, але не пропонуються для нових.</Text>

            <Text style={[styles.settingsSectionTitle,{color:palette.text,marginTop:22}]}>Підключені мотошколи</Text>
            <Text style={{fontSize:11,color:palette.muted,lineHeight:16,marginBottom:8}}>Школи, доступні через підключений обліковий запис. Їхні каталоги керуються організацією.</Text>
            {schools.filter(item => item.source === 'organization').map(item => <View key={'connected:'+item.id} style={[styles.settingsItem,{borderColor:palette.border,backgroundColor:palette.input,paddingVertical:12}]}>
              <View style={{flexDirection:'row',alignItems:'flex-start',gap:9}}>
                <View style={[styles.schoolColorDot,{backgroundColor:item.color,marginTop:5}]} />
                <View style={{flex:1,minWidth:0}}>
                  <Text style={{fontSize:13,fontWeight:'800',color:item.active?palette.text:palette.muted,flexShrink:1}}>{item.name}</Text>
                  <Text style={{fontSize:10,color:palette.muted,marginTop:3}}>{item.active?'Підключена · активна':'Підключена · вимкнена'}</Text>
                </View>
              </View>
              <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:7,marginTop:10}}>
                {editingSchoolId === item.id ? <>
                  {SCHOOL_COLORS.map(color => <Pressable key={color} accessibilityRole="button" onPress={() => setSchoolColorDraft(color)} style={{width:24,height:24,borderRadius:12,backgroundColor:color,borderWidth:schoolColorDraft===color?3:1,borderColor:palette.border}} />)}
                  <Pressable style={styles.settingsSaveAction} onPress={() => saveSchoolName(item.id)}><Text style={styles.settingsSaveActionText}>✓  Зберегти</Text></Pressable>
                </> : <Pressable style={[styles.settingsActionButton,{minWidth:92,borderColor:palette.border,backgroundColor:palette.panel}]} onPress={() => {setEditingSchoolId(item.id);setSchoolDraft(item.name);setSchoolColorDraft(item.color);}}><Text style={[styles.settingsActionButtonText,{color:palette.text}]}>Колір</Text></Pressable>}
                <Pressable style={[styles.settingsActionButton,{minWidth:92,borderColor:palette.border,backgroundColor:palette.panel}]} onPress={() => refreshSchoolCatalogCache(item)}><Text style={[styles.settingsActionButtonText,{color:palette.text}]}>↻  Оновити</Text></Pressable>
                <Pressable style={[styles.settingsActionButton,{minWidth:92,borderColor:'#C2413B',backgroundColor:isDark?'#3A2424':'#FDECEC'}]} onPress={() => clearSchoolCatalogCache(item)}><Text style={[styles.settingsActionButtonText,{color:'#C2413B'}]}>⌫  Очистити</Text></Pressable>
                <Pressable style={[styles.settingsActionButton,{minWidth:110,backgroundColor:item.active?(isDark?'#3A2424':'#FDECEC'):(isDark?'#18372F':'#EAF5F0'),borderColor:item.active?'#C2413B':'#176B55'}]} onPress={() => setSchools(prev => prev.map(school => school.id === item.id ? {...school,active:!school.active}:school))}><Text style={[styles.settingsActionButtonText,{color:item.active?'#C2413B':'#176B55'}]}>{item.active?'Вимкнути':'Увімкнути'}</Text></Pressable>
              </View>
            </View>)}
            {schools.some(isOrganizationSchool) ? <>
              <Text style={{color:palette.text,fontSize:13,fontWeight:'900',marginTop:12,marginBottom:7}}>Навчальні програми підключених шкіл</Text>
            {schools.filter(isOrganizationSchool).map(school => {
              const schoolCourses = courseTemplates.filter(item => item.organizationId === school.organizationId &&
                item.schoolIds.includes(school.schoolId));
              const schoolTypes = lessonTypes.filter(item => item.organizationId === school.organizationId &&
                item.schoolIds?.includes(school.schoolId) && !item.archived);
              const linkedCourseTypeIds = new Set(schoolCourses.map(item => item.lessonTypeId).filter((id): id is string => Boolean(id)));
              const courseTypes = schoolTypes.filter(item => Boolean(item.courseLength) && !linkedCourseTypeIds.has(item.id));
              const oneOffTypes = schoolTypes.filter(item => !item.courseLength);
              return <View key={'catalog-school:' + school.id} style={{marginBottom:14}}>
                <View style={{flexDirection:'row',alignItems:'center',gap:8,marginBottom:7}}>
                  <View style={[styles.schoolColorDot,{backgroundColor:school.color}]} />
                  <Text style={{color:palette.text,fontSize:13,fontWeight:'900',flex:1}}>{school.name}</Text>
                </View>
                <Text style={{color:palette.muted,fontSize:11,fontWeight:'900',marginBottom:3}}>КУРСИ</Text>
                {schoolCourses.length ? <Text style={{color:palette.muted,fontSize:10,marginBottom:6}}>Каталог школи доступний лише для перегляду. Керування — у вебкабінеті.</Text> : null}
                {schoolCourses.map(item => renderCourseTemplateItem(item, school.id))}
                {courseTypes.map(item => renderLessonTypeItem(item, school.id))}
                <Text style={{color:palette.muted,fontSize:11,fontWeight:'900',marginTop:8,marginBottom:5}}>РАЗОВІ ЗАНЯТТЯ</Text>
                {oneOffTypes.map(item => renderLessonTypeItem(item, school.id))}
                {!schoolCourses.length && !courseTypes.length && !oneOffTypes.length ? <Text style={[styles.settingsHint,{color:palette.muted,marginBottom:6}]}>Для цієї школи курси й разові заняття не налаштовані.</Text> : null}
              </View>;
            })}
            </> : null}
          
</ScrollView>
        </View></View>
      </Modal>

      <Modal visible={moreMenuVisible} transparent animationType="fade" onRequestClose={() => { setMoreMenuVisible(false); setActiveTab('home'); }}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard,{backgroundColor:palette.panel,maxWidth:380,width:'100%'}]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>INSTRUCTOR PRO</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Ще</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Закрити')} onPress={() => { setMoreMenuVisible(false); setActiveTab('home'); }}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
            </View>
            <Pressable accessibilityRole="button" onPress={() => { setMoreMenuVisible(false); setSettingsVisible(true); }} style={{flexDirection:'row',alignItems:'center',gap:13,padding:14,borderWidth:1,borderColor:palette.border,borderRadius:12,backgroundColor:palette.input,marginBottom:10}}>
              <View style={{width:44,height:44,borderRadius:11,backgroundColor:palette.button,alignItems:'center',justifyContent:'center'}}>
                <Text style={{fontSize:25,color:palette.text}}>⚙️</Text>
              </View>
              <View style={{flex:1}}>
                <Text style={{fontSize:14,fontWeight:'900',color:palette.text}}>{t('Налаштування')}</Text>
                <Text style={{fontSize:11,color:palette.muted,marginTop:3}}>{t('Мова, календар, мотошколи та типи занять')}</Text>
              </View>
              <Text style={{fontSize:24,color:palette.muted}}>›</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setMoreMenuVisible(false); setBackupVisible(true); }} style={{flexDirection:'row',alignItems:'center',gap:13,padding:14,borderWidth:1,borderColor:palette.border,borderRadius:12,backgroundColor:palette.input}}>
              <View style={{width:44,height:44,borderRadius:11,backgroundColor:palette.button,alignItems:'center',justifyContent:'center'}}>
                <Text style={{fontSize:25,color:palette.text}}>🗃️</Text>
              </View>
              <View style={{flex:1}}>
                <Text style={{fontSize:14,fontWeight:'900',color:palette.text}}>{t('Резервне копіювання')}</Text>
                <Text style={{fontSize:11,color:palette.muted,marginTop:3}}>{t('Створення, експорт і відновлення архівів')}</Text>
              </View>
              <Text style={{fontSize:24,color:palette.muted}}>›</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={backupVisible} transparent animationType="fade" onRequestClose={() => { setBackupVisible(false); setActiveTab('home'); }}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.settingsModalCard,{backgroundColor:palette.panel,maxHeight:'88%'}]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>ДАНІ ТА БЕЗПЕКА</Text><Text style={[styles.modalTitle,{color:palette.text}]}>{t('Резервне копіювання')}</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel={t('Закрити')} onPress={() => { setBackupVisible(false); setActiveTab('home'); }}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <LocalBackupSettings palette={palette} isDark={isDark} onRestored={applyRestoredBackup} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={schoolEditorVisible} transparent animationType="fade" onRequestClose={() => setSchoolEditorVisible(false)}>
        <View style={styles.modalBackdrop}><View style={[styles.modalCard,{backgroundColor:palette.panel}]}>
          <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>ДОВІДНИК</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Нова мотошкола</Text></View><Pressable onPress={() => setSchoolEditorVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable></View>
          <Text style={[styles.fieldLabel,{color:palette.muted}]}>Назва мотошколи</Text>
          <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={newSchoolName} onChangeText={setNewSchoolName} placeholder="Наприклад: Мотошкола" autoFocus returnKeyType="done" onSubmitEditing={addSchool} />
          <Text style={{fontSize:12,color:palette.muted,marginTop:12}}>Колір буде призначено автоматично. За потреби його можна змінити в налаштуваннях довідника.</Text>
          <View style={styles.modalActions}><Pressable style={[styles.settingsActionButton,{borderColor:palette.border,backgroundColor:palette.button}]} onPress={() => setSchoolEditorVisible(false)}><Text style={[styles.settingsActionButtonText,{color:palette.text}]}>{t('Скасувати')}</Text></Pressable><Pressable style={styles.saveButton} onPress={addSchool}><Text style={styles.saveText}>{t('Зберегти мотошколу')}</Text></Pressable></View>
        </View></View>
      </Modal>

      <Modal visible={typeEditorVisible} transparent animationType="fade" onRequestClose={() => setTypeEditorVisible(false)}>
        <View style={styles.modalBackdrop}><View style={[styles.modalCard,{backgroundColor:palette.panel}]}>
          <View style={styles.modalHeader}><View><Text style={styles.modalEyebrow}>ДОВІДНИК</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Новий тип заняття</Text></View><Pressable onPress={() => setTypeEditorVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable></View>
          <Text style={[styles.fieldLabel,{color:palette.muted}]}>Назва</Text>
          <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={newTypeName} onChangeText={setNewTypeName} placeholder="Наприклад: Основний курс водіння" autoFocus />
          <Text style={[styles.fieldLabel,{color:palette.muted,marginTop:16}]}>Формат заняття</Text>
          <View style={styles.directoryChoices}>
            {(['single','course'] as const).map(kind => <Pressable key={kind} style={[styles.directoryChoice,{paddingVertical:12,borderWidth:typeEditorKind===kind?2:1,borderColor:typeEditorKind===kind?'#176B55':palette.border,backgroundColor:typeEditorKind===kind?(isDark?'#176B5540':'#DDF3E9'):'transparent'}]} onPress={() => setTypeEditorKind(kind)}>
              <Text style={{color:typeEditorKind===kind?'#176B55':palette.text,fontWeight:'800',fontSize:13}}>{kind==='single'?'Разове заняття':'Курс'}{typeEditorKind===kind?'  ✓':''}</Text>
            </Pressable>)}
          </View>
          {typeEditorKind==='course' ? <><Text style={[styles.fieldLabel,{color:palette.muted,marginTop:16}]}>Кількість занять у курсі</Text><TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={typeEditorLength} onChangeText={value=>setTypeEditorLength(value.replace(/[^0-9]/g,''))} keyboardType="number-pad" placeholder="10" /><Text style={{color:palette.muted,fontSize:11,marginTop:12}}>Індикатор курсу · {Math.max(0,Math.min(200,Number(typeEditorLength)||0))} занять</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:5,marginTop:8}}>{Array.from({length:Math.max(0,Math.min(200,Number(typeEditorLength)||0))},(_,index)=><View key={index} style={{width:10,height:10,borderRadius:5,backgroundColor:palette.border}} />)}</View></> : <Text style={{color:palette.muted,fontSize:12,marginTop:14}}>Разове заняття не має лічильника курсу.</Text>}
          <View style={styles.modalActions}><View/><Pressable style={styles.saveButton} onPress={addLessonType}><Text style={styles.saveText}>{t('Зберегти тип')}</Text></Pressable></View>
        </View></View>
      </Modal>

      <Modal visible={calendarModalVisible} transparent animationType="fade" onRequestClose={() => setCalendarModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.calendarModalCard,{backgroundColor:palette.panel}]}>
            <View style={styles.modalHeader}>
              <View><Text style={styles.modalEyebrow}>INSTRUCTOR PRO</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Обліковий запис і сервіси</Text></View>
              <Pressable onPress={() => setCalendarModalVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
            </View>
            <ScrollView style={{maxHeight:520}} keyboardShouldPersistTaps="handled">
            <View style={{borderWidth:1,borderColor:palette.border,borderRadius:12,padding:12,marginBottom:14}}>
              <Text style={[styles.calendarOptionTitle,{color:palette.text}]}>Обліковий запис Instructor Pro</Text>
              <Text style={[styles.calendarOptionMeta,{color:palette.muted,marginTop:5}]}>{mobileSession ? `Підключено: ${mobileSession.user.email}` : 'Не підключено. Вхід потрібен для синхронізації між пристроями.'}</Text>
              {!mobileAuthReady ? <ActivityIndicator color="#176B55" style={{marginTop:10}} /> : mobileSession ?
                <Pressable style={[styles.calendarRefreshButton,{borderColor:palette.border,marginTop:10,alignSelf:'flex-start'}]} onPress={signOutMobile}><Text style={[styles.calendarRefreshText,{color:palette.text}]}>Вийти з Instructor Pro</Text></Pressable> :
                <Pressable style={{backgroundColor:'#176B55',borderRadius:9,padding:11,marginTop:10,alignItems:'center'}} onPress={() => void signInMobile()} disabled={mobileAuthBusy}><Text style={{color:'#FFFFFF',fontWeight:'800'}}>{mobileAuthBusy ? 'Підключення…' : 'Увійти через Google'}</Text></Pressable>}
              {mobileAuthError ? <Text style={{color:'#C2413B',fontSize:12,marginTop:8}}>{mobileAuthError}</Text> : null}
            </View>
            <View style={{borderWidth:1,borderColor:palette.border,borderRadius:12,padding:12}}>
              <Text style={[styles.calendarOptionTitle,{color:palette.text}]}>Google Calendar</Text>
              <Text style={[styles.calendarOptionMeta,{color:palette.muted,marginTop:5}]}>{googleState === 'connected' ? `Підключено${googleEmail ? `: ${googleEmail}` : ''}` : 'Не підключено. Можна користуватися додатком і без календаря.'}</Text>
              {googleState !== 'connected' ? <Pressable style={{backgroundColor:'#176B55',borderRadius:9,padding:11,marginTop:10,alignItems:'center'}} onPress={() => void connectGoogleCalendar()} disabled={googleBusy || googleState === 'checking'}><Text style={{color:'#FFFFFF',fontWeight:'800'}}>{googleBusy ? 'Підключення…' : 'Підключити Google Calendar'}</Text></Pressable> : <>
                <Text style={[styles.calendarModalHint,{color:palette.muted,marginTop:12}]}>Оберіть календар, у який додаватимуться заняття.</Text>
                {calendarLoading ? <ActivityIndicator color="#176B55" style={{marginVertical:16}} /> : googleCalendars.length === 0 ? <Text style={[styles.calendarEmpty,{color:palette.muted}]}>Доступних календарів не знайдено. Спробуйте оновити список.</Text> :
                  <ScrollView style={{maxHeight:230}} keyboardShouldPersistTaps="handled">{googleCalendars.map(calendar => <Pressable key={calendar.id} style={[styles.calendarOption,{borderColor:palette.border,backgroundColor:calendar.id === selectedCalendarId ? palette.button : 'transparent'}]} onPress={() => void chooseGoogleCalendar(calendar.id)} disabled={googleBusy}><View style={{flex:1}}><Text style={[styles.calendarOptionTitle,{color:palette.text}]}>{calendar.summary}{calendar.primary ? ' · Основний' : ''}</Text><Text style={[styles.calendarOptionMeta,{color:palette.muted}]}>{calendar.timeZone || 'Часовий пояс Google Calendar'}</Text></View>{calendar.id === selectedCalendarId ? <Text style={styles.calendarSelected}>✓</Text> : null}</Pressable>)}</ScrollView>}
                <View style={styles.calendarModalActions}><Pressable style={[styles.calendarDisconnectButton,{borderColor:palette.border}]} onPress={disconnectGoogleCalendar} disabled={googleBusy}><Text style={styles.calendarDisconnectText}>{t('Відключити')}</Text></Pressable><Pressable style={[styles.calendarRefreshButton,{borderColor:palette.border}]} onPress={() => setCalendarReloadKey(value => value + 1)} disabled={calendarLoading || googleBusy}><Text style={[styles.calendarRefreshText,{color:palette.text}]}>{t('Оновити список')}</Text></Pressable></View>
              </>}
              {googleMessage ? <Text style={[styles.calendarOptionMeta,{color:palette.muted,marginTop:8}]}>{googleMessage}</Text> : null}
            </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={phoneCountryPickerVisible} transparent animationType="fade" onRequestClose={() => setPhoneCountryPickerVisible(false)}>
        <View style={styles.modalBackdrop}><View style={[styles.modalCard,{backgroundColor:palette.panel,maxHeight:'80%'}]}>
          <View style={styles.modalHeader}><Text style={[styles.modalTitle,{color:palette.text}]}>Оберіть країну</Text><Pressable onPress={() => setPhoneCountryPickerVisible(false)}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable></View>
          <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text,marginBottom:10}]} value={phoneCountrySearch} onChangeText={setPhoneCountrySearch} placeholder="Пошук країни або коду" autoCapitalize="none" />
          <ScrollView keyboardShouldPersistTaps="handled">
            {PHONE_COUNTRIES.filter(country => !phoneCountrySearch || country.name.toLowerCase().includes(phoneCountrySearch.toLowerCase()) || country.code.includes(phoneCountrySearch.replace(/\D/g,''))).map(country => <Pressable key={country.code} onPress={() => { const source = phoneCountryTarget === 'student' ? studentPhoneDraft : form.studentPhone; const currentDigits=source.replace(/\D/g,''); const oldNational=currentDigits.startsWith(phoneCountry.code)?currentDigits.slice(phoneCountry.code.length):currentDigits; const national=phoneCountry.code==='380' && oldNational.startsWith('0')?oldNational.slice(1):oldNational; setPhoneCountry(country); if (phoneCountryTarget === 'student') setStudentPhoneDraft(formatPhone(national,country)); else setField('studentPhone',formatPhone(national,country)); setPhoneCountryPickerVisible(false); }} style={{paddingVertical:12,borderBottomWidth:1,borderBottomColor:palette.border,flexDirection:'row',justifyContent:'space-between'}}>
              <Text style={{color:palette.text}}>{country.flag}  {country.name}</Text><Text style={{color:palette.muted}}>+{country.code}</Text>
            </Pressable>)}
          </ScrollView>
        </View></View>
      </Modal>

      <Modal visible={Boolean(remoteEditing)} transparent animationType="fade" onRequestClose={() => setRemoteEditing(null)}>
        <View style={styles.modalBackdrop}><View style={[styles.modalCard,{backgroundColor:palette.panel}]}>
          <View style={styles.modalHeader}>
            <View style={{flex:1}}><Text style={styles.modalEyebrow}>СЕРВЕРНЕ ЗАНЯТТЯ</Text><Text style={[styles.modalTitle,{color:palette.text}]}>Редагування заняття</Text></View>
            <Pressable onPress={() => setRemoteEditing(null)} disabled={remoteEditBusy}><Text style={[styles.closeButton,{color:palette.muted}]}>×</Text></Pressable>
          </View>
          {remoteEditing ? <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Учень і мотошкола</Text>
            <Text style={{color:palette.text,fontWeight:'800',marginBottom:4}}>{remoteEditing.student}</Text>
            <Text style={{color:palette.muted,marginBottom:12}}>{remoteEditing.school} · {remoteEditing.type}</Text>
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Статус заняття</Text>
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:14}}>
              {([
                ['completed','Проведено'],
                ['no_show','Неявка'],
              ] as [LessonStatus,string][]).map(([status,label]) => {
                const active = remoteEditing.status === status;
                const tint = status === 'completed' ? '#16845B' : '#B42318';
                return <Pressable key={status} accessibilityRole="button" accessibilityState={{selected:active}} disabled={remoteEditBusy || active} onPress={() => saveRemoteStatus(status)} style={{flexGrow:1,minWidth:120,paddingVertical:11,paddingHorizontal:10,borderRadius:10,borderWidth:1,borderColor:active?tint:palette.border,backgroundColor:active?(isDark?tint+'33':tint+'18'):palette.button,opacity:remoteEditBusy?0.55:1,alignItems:'center'}}>
                  <Text style={{fontSize:12,fontWeight:'900',color:active?tint:palette.text}}>{active?'✓ ':''}{label}</Text>
                </Pressable>;
              })}
            </View>
            {['scheduled','completed'].includes(remoteEditing.status || 'scheduled') ? <>
              <Text style={[styles.fieldLabel,{color:palette.muted}]}>Оплата заняття</Text>
              <Pressable accessibilityRole="button" disabled={remoteEditBusy} onPress={() => saveRemotePayment(remoteEditing.paymentReceived !== true)} style={{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:10,borderWidth:1,borderColor:palette.border,backgroundColor:palette.button,marginBottom:14,opacity:remoteEditBusy?0.55:1}}>
                <View style={{width:13,height:13,borderRadius:7,backgroundColor:remoteEditing.status==='completed'?(remoteEditing.paymentReceived?'#16A36A':'#B42318'):(remoteEditing.paymentReceived?'#2563EB':'#D97706')}} />
                <Text style={{fontSize:13,fontWeight:'800',color:palette.text}}>{remoteEditing.paymentReceived ? 'Оплачено · натисніть, щоб скасувати оплату' : 'Не оплачено · натисніть, щоб позначити оплату'}</Text>
              </Pressable>
            </> : null}
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Дата (РРРР-ММ-ДД)</Text>
            <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={remoteEditDate} onChangeText={setRemoteEditDate} placeholder="2026-12-11" />
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Початок (ГГ:ХХ)</Text>
            <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={remoteEditTime} onChangeText={setRemoteEditTime} placeholder="09:00" keyboardType="numbers-and-punctuation" />
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Тривалість, хвилин</Text>
            <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={remoteEditDuration} onChangeText={setRemoteEditDuration} keyboardType="number-pad" />
            <Text style={{color:palette.muted,fontSize:12,marginTop:4}}>Навчальні одиниці: {Number.isFinite(Number(remoteEditDuration)) ? (Math.round(Number(remoteEditDuration)/60*10)/10).toLocaleString(getLocale()) : '—'}</Text>
            <Pressable disabled={remoteEditBusy} onPress={() => void saveRemoteEdit()} style={{backgroundColor:'#176B55',borderRadius:10,padding:14,alignItems:'center',marginTop:18,opacity:remoteEditBusy?0.6:1}}>
              <Text style={{color:'#FFFFFF',fontWeight:'900'}}>{remoteEditBusy ? 'Збереження…' : 'Зберегти на сервері'}</Text>
            </Pressable>
            <Pressable disabled={remoteEditBusy} onPress={() => setRemoteEditing(null)} style={{padding:12,alignItems:'center'}}><Text style={{color:palette.muted}}>Скасувати</Text></Pressable>
          </ScrollView> : null}
        </View></View>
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
            {!editing && voiceTranscript ? <Text style={[styles.voiceTranscript,{color:palette.text}]}>Розпізнано: {voiceTranscript}</Text> : null}
            <Text style={[styles.fieldLabel,{color:palette.muted}]}>Учень *</Text>
            <TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={form.student} onChangeText={v=>{ setField('student',v); if (normalizeStudentName(v) !== normalizeStudentName(form.student)) setField('studentPhone',''); }} placeholder="Ім’я та прізвище" autoCapitalize="words" />
            {studentSuggestions.length > 0 ? <View style={[styles.studentSuggestions,{backgroundColor:palette.panel,borderColor:palette.border}]}>
              {studentSuggestions.map(student => <Pressable key={student.id} style={styles.studentSuggestion} onPress={() => selectExistingStudent(student)}>
                <Text style={[styles.studentSuggestionName,{color:palette.text}]}>{student.name}</Text>
                {student.phone ? <Text style={[styles.studentSuggestionPhone,{color:palette.muted}]}>{student.phone}</Text> : null}
              </Pressable>)}
            </View> : null}
            <Text style={styles.fieldLabel}>Телефон учня</Text>
            <View style={{flexDirection:'row',gap:8,alignItems:'center'}}>
              <Pressable onPress={() => { setPhoneCountrySearch(''); setPhoneCountryPickerVisible(true); }} style={{minHeight:48,paddingHorizontal:10,borderRadius:10,borderWidth:1,borderColor:palette.border,backgroundColor:palette.input,justifyContent:'center',flexDirection:'row',alignItems:'center',gap:6}}>
                <Text style={{color:palette.text,fontSize:14}}>{phoneCountry.flag} +{phoneCountry.code} ▾</Text>
              </Pressable>
              <TextInput style={[styles.input,{flex:1,backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={formatPhone(form.studentPhone,phoneCountry).replace(`+${phoneCountry.code} `,'')} onChangeText={v=>setField('studentPhone',formatPhone(v,phoneCountry))} placeholder={phoneCountry.groups.map(n=>'•'.repeat(n)).join(' ')} keyboardType="phone-pad" />
            </View>
            <Text style={styles.fieldLabel}>Мотошкола</Text>
            <View style={[styles.directoryChoices,{flexWrap:'wrap'}]}>
              <Pressable
                style={[
                  styles.directoryChoice,
                  {
                    borderColor: !form.school ? '#176B55' : palette.border,
                    borderWidth: !form.school ? 2 : 1,
                    backgroundColor: !form.school
                      ? (isDark ? '#176B5540' : '#DDF3E9')
                      : 'transparent',
                    opacity: !form.school ? 1 : 0.48,
                  },
                ]}
                onPress={() => setField('school', '')}
              >
                <Text
                  style={{
                    color: !form.school ? '#176B55' : palette.muted,
                    fontSize: 12,
                    fontWeight: !form.school ? '900' : '500',
                  }}
                >
                  {t('Без школи')}
                </Text>
              </Pressable>

              {(editing ? schools.filter(item => item.active) : creatableSchools).map(item => {
                const selected = form.schoolId === item.id;

                return (
                  <Pressable
                    key={item.id}
                    style={[
                      styles.directoryChoice,
                      {
                        borderColor: selected ? item.color : palette.border,
                        borderWidth: selected ? 2 : 1,
                        backgroundColor: selected
                          ? item.color + (isDark ? '45' : '30')
                          : 'transparent',
                        opacity: selected ? 1 : 0.48,
                      },
                    ]}
                    onPress={() => setForm(prev => ({ ...prev, school: item.name, schoolId: item.id }))}
                  >
                    <View
                      style={[
                        styles.schoolColorDot,
                        { backgroundColor: item.color },
                      ]}
                    />
                    <Text
                      style={{
                        color: selected ? palette.text : palette.muted,
                        fontSize: 12,
                        fontWeight: selected ? '900' : '500',
                      }}
                    >
                      {selected ? '✓ ' : ''}
                      {item.name}
                      {' · '}{item.source === 'organization' ? 'ПРИЄДНАНА' : 'ЛОКАЛЬНА'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={[styles.fieldRow,{alignItems:'flex-start'}]}>
  <View style={{flex:1,minWidth:0}}>
    <Text style={styles.fieldLabel}>Час початку</Text>
    <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
      {[
        { label: 'ГОД', value: form.time.slice(0,2), onUp: () => adjustStartHour(1), onDown: () => adjustStartHour(-1), min: Number(form.time.slice(0,2)) <= 7, max: Number(form.time.slice(0,2)) >= 21 },
        { label: 'ХВ', value: form.time.slice(3,5), onUp: () => adjustStartMinute(1), onDown: () => adjustStartMinute(-1), min: false, max: false },
      ].map((part,index)=><View key={part.label} style={{width: index===0 ? 66 : 76,alignItems:'center',borderWidth:1,borderColor:palette.border,borderRadius:11,backgroundColor:palette.input,paddingVertical:4}}>
        <Pressable accessibilityRole="button" accessibilityLabel={index===0?'Збільшити години':'Збільшити хвилини'} disabled={part.max} onPress={part.onUp} style={{width:'100%',alignItems:'center',paddingVertical:3,opacity:part.max?0.3:1}}>
          <Text style={{fontSize:17,fontWeight:'900',color:palette.text}}>⌃</Text>
        </Pressable>
        <Text style={{fontSize:9,fontWeight:'800',letterSpacing:0.8,color:palette.muted}}>{part.label}</Text>
        <Text style={{fontSize:23,fontWeight:'900',fontVariant:['tabular-nums'],color:palette.text,paddingVertical:1}}>{part.value}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={index===0?'Зменшити години':'Зменшити хвилини'} disabled={part.min} onPress={part.onDown} style={{width:'100%',alignItems:'center',paddingVertical:3,opacity:part.min?0.3:1}}>
          <Text style={{fontSize:17,fontWeight:'900',color:palette.text}}>⌄</Text>
        </Pressable>
      </View>)}
      <Text style={{fontSize:10,color:palette.muted,marginLeft:2}}>крок {effectiveSlotStep > 0 ? effectiveSlotStep + ' хв' : '1 хв'}</Text>
    </View>
    <Text style={{fontSize:10,color:palette.muted,marginTop:4}}>{effectiveSlotStep > 0 ? 'Доступні хвилини відповідають налаштованому кроку' : 'Можна вибрати будь-яку хвилину'}{selectedOrganizationId && (schoolSlotStep > 0 || instructorSlotStep > 0) ? ' · правила мотошколи та інструктора' : ''}</Text>
  </View>
  <View style={{width:92,flexGrow:0}}>
    <Text style={styles.fieldLabel}>Тривалість, хв</Text>
    <TextInput style={[styles.input,{width:'100%',textAlign:'center',paddingHorizontal:6}]} value={form.duration} onChangeText={v=>setField('duration',v)} keyboardType="numeric" placeholder="60" />
  </View>
</View>
            {timeConflictDetected ? <View style={styles.suggestionsPanel}>
              <Text style={styles.suggestionsTitle}>Цей час зайнятий. {timeSuggestions.length > 0 ? 'Найближчі вільні початки:' : 'На цей день немає вільного вікна такої тривалості.'}</Text>
              {timeSuggestions.length > 0 ? <View style={styles.suggestionsRow}>{timeSuggestions.map(time => <Pressable key={time} style={styles.suggestionButton} onPress={() => { setField('time',time); setTimeSuggestions([]); setTimeConflictDetected(false); }}><Text style={styles.suggestionText}>{time}</Text></Pressable>)}</View> : null}
              <Text style={styles.suggestionsHint}>Тривалість заняття: {form.duration} хв. Час можна змінити вручну.</Text>
            </View> : null}
            <Text style={styles.fieldLabel}>Тип заняття</Text>
            <View style={[styles.directoryChoices,{flexWrap:'wrap'}]}>
              {availableLessonTypes.length === 0 ? <Text style={{color:palette.muted,fontSize:12,paddingVertical:8}}>Оберіть створений тип — спочатку додайте його в налаштуваннях довідників.</Text> : availableLessonTypes.map(item => <Pressable key={item.id} style={[styles.directoryChoice,{maxWidth:'100%',flexShrink:1,borderColor:palette.border,backgroundColor:form.type === item.name ? palette.button : 'transparent'}]} onPress={() => handleLessonTypeSelect(item)}><Text style={{color:palette.text,fontSize:12,flexShrink:1}}>{t(item.name)}</Text></Pressable>)}
            </View>
            {startingNewCourse ? <View style={{marginTop:12}}>
              <Text style={styles.fieldLabel}>Оплачено занять (із {lessonTypes.find(item => item.name === form.type)?.courseLength || 0})</Text>
              <TextInput style={styles.input} value={form.paidLessons} onChangeText={v=>setForm(prev=>({...prev,paidLessons:v.replace(/[^0-9]/g,'')}))} keyboardType="numeric" placeholder="0" />
              <Text style={{fontSize:10,color:palette.muted,marginTop:5}}>Вкажіть фактично оплачену кількість. Якщо учень лише записався — залиште 0.</Text>
            </View> : null}
            <>
              <View style={styles.fieldRow}><View style={{flex:1}}><Text style={styles.fieldLabel}>Вартість, ₴</Text><TextInput style={styles.input} value={form.price} onChangeText={v=>setField('price',v)} keyboardType="numeric" placeholder="1000" /></View><View style={{flex:1}}><Text style={styles.fieldLabel}>Оренда, ₴</Text><TextInput style={styles.input} value={form.rent} onChangeText={v=>setField('rent',v)} keyboardType="numeric" placeholder="200" /></View></View>
              <View style={{marginTop:12,padding:12,borderWidth:1,borderColor:palette.border,borderRadius:10,gap:8}}>

              <Pressable onPress={()=>setForm(prev=>({...prev,paymentReceived:!prev.paymentReceived,receivedAmount:prev.receivedAmount||prev.price}))} style={{flexDirection:'row',alignItems:'center',gap:9}}>
                <View style={{width:20,height:20,borderRadius:5,borderWidth:1.5,borderColor:form.paymentReceived?'#176B55':palette.muted,backgroundColor:form.paymentReceived?'#176B55':'transparent',alignItems:'center',justifyContent:'center'}}>{form.paymentReceived?<Text style={{color:'#fff',fontSize:13,fontWeight:'900'}}>✓</Text>:null}</View>
                <Text style={{fontSize:12,fontWeight:'800',color:palette.text}}>{t('Оплату отримано')}</Text>
              </Pressable>
              {form.paymentReceived ? <><Text style={styles.fieldLabel}>Фактично отримано, ₴</Text><TextInput style={[styles.input,{backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={form.receivedAmount} onChangeText={v=>setForm(prev=>({...prev,receivedAmount:v}))} keyboardType="numeric" placeholder={form.price||'Сума оплати'} /></> : <Text style={{fontSize:10,color:palette.muted}}>Неоплачене заняття не потрапить у грошову аналітику.</Text>}
              </View>
            </>
            {pendingCoursePaymentWarning ? <View style={{marginTop:12,padding:11,borderRadius:9,backgroundColor:isDark?'#49351D':'#FFF4DF',borderWidth:1,borderColor:'#D97706'}}><Text style={{fontSize:12,fontWeight:'800',color:isDark?'#FBBF24':'#92400E'}}>Є неоплачені заняття</Text><Text style={{fontSize:11,color:palette.text,marginTop:3}}>{pendingCoursePaymentWarning} Запис на заняття не блокується.</Text></View> : null}
            <Text style={styles.fieldLabel}>Коментар</Text><TextInput style={[styles.input,{height:76,textAlignVertical:'top',backgroundColor:palette.input,borderColor:palette.border,color:palette.text}]} value={form.comment} onChangeText={v=>setField('comment',v)} multiline placeholder="Додаткова інформація" />
          </ScrollView>
          {editing ? <View style={{marginTop:12}}><Text style={styles.fieldLabel}>Статус заняття</Text><View style={[styles.directoryChoices,{flexWrap:'wrap'}]}>{([['scheduled','Заплановано'],['completed','Проведено'],['no_show','Не відбулося'],['cancelled','Скасовано'],['needs_confirmation','Потребує підтвердження']] as [LessonStatus,string][]).map(([status,label])=><Pressable key={status} style={[styles.directoryChoice,{borderColor:palette.border,backgroundColor:(editing.status||'scheduled')===status?palette.button:'transparent'}]} onPress={()=>updateLessonStatus(editing,status)}><Text style={{color:palette.text,fontSize:11}}>{t(label)}</Text></Pressable>)}</View></View>:null}
          <View style={styles.modalActions}>{editing ? <View style={styles.editActions}><Pressable style={styles.deleteButton} onPress={deleteLesson}><Text style={styles.deleteText}>{t('Видалити')}</Text></Pressable>{canCreateLocalLessons ? <Pressable style={styles.copyButton} onPress={() => copyLesson(editing)}><Text style={styles.copyButtonText}>{t('Копіювати')}</Text></Pressable> : null}</View> : <View/>}<Pressable style={styles.saveButton} onPress={saveLesson}><Text style={styles.saveText}>{t('Зберегти заняття')}</Text></Pressable></View>
        </View></View>
      </Modal>
    </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,height:'100%',backgroundColor:'#F4F6FA',overflow:'hidden'}, page:{flex:1,minHeight:0,overflow:'hidden',paddingHorizontal:22,paddingTop:14,maxWidth:1180,width:'100%',alignSelf:'center'},
  homeDashboard:{flex:1,minHeight:0},homeDashboardContent:{paddingBottom:16,gap:12},homeDemoLink:{flexDirection:'row',alignItems:'center',gap:11,borderWidth:1,borderRadius:14,padding:12},homeDemoIcon:{width:36,height:36,borderRadius:11,backgroundColor:'#176B5518',alignItems:'center',justifyContent:'center'},homeDemoIconText:{fontSize:20,fontWeight:'900',color:'#176B55'},homeDemoCopy:{flex:1,minWidth:0},homeDemoTitle:{fontSize:12,fontWeight:'900'},homeDemoSubtitle:{fontSize:10,marginTop:3},homeDemoArrow:{fontSize:25,fontWeight:'400'},homeGreeting:{borderWidth:1,borderRadius:18,padding:18},homeEyebrow:{fontSize:11,fontWeight:'700',textTransform:'capitalize'},homeTitle:{fontSize:24,fontWeight:'900',marginTop:7},homeSubtitle:{fontSize:12,marginTop:6},homeQuickActions:{flexDirection:'row',alignItems:'center',gap:8,marginTop:16,flexWrap:'wrap'},homePrimaryAction:{backgroundColor:'#176B55',borderRadius:11,paddingHorizontal:14,paddingVertical:11},homePrimaryActionText:{color:'#fff',fontSize:12,fontWeight:'900'},homeSecondaryAction:{borderWidth:1,borderRadius:11,paddingHorizontal:12,paddingVertical:11},homeSecondaryActionText:{fontSize:12,fontWeight:'800'},homeMetricRow:{flexDirection:'row',gap:10},homeMetric:{flex:1,minWidth:0,borderWidth:1,borderRadius:14,padding:14},homeMetricLabel:{fontSize:9,fontWeight:'800',letterSpacing:0.7},homeMetricValue:{fontSize:20,fontWeight:'900',marginTop:8},homeUpcoming:{borderWidth:1,borderRadius:16,padding:14},homeSectionHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:8},homeSectionTitle:{fontSize:15,fontWeight:'900'},homeLink:{fontSize:11,fontWeight:'800',color:'#176B55'},homeLessonRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:11,borderTopWidth:1},homeLessonTime:{minWidth:52,borderRadius:8,paddingVertical:8,alignItems:'center'},homeLessonTimeText:{fontSize:12,fontWeight:'900'},homeLessonStudent:{fontSize:13,fontWeight:'800'},homeLessonMeta:{fontSize:10,marginTop:3},homeLessonDot:{width:8,height:8,borderRadius:4},homeEmpty:{fontSize:12,lineHeight:18,paddingVertical:18,textAlign:'center'},bottomNav:{height:66,flexDirection:'row',alignItems:'center',justifyContent:'space-around',borderTopWidth:1,marginHorizontal:-22,paddingHorizontal:8,paddingBottom:Platform.OS === 'android'?4:0},bottomNavItem:{flex:1,height:60,alignItems:'center',justifyContent:'center',gap:2},bottomNavIcon:{fontSize:23,lineHeight:27,fontWeight:'800'},bottomNavLabel:{fontSize:9,fontWeight:'800'},bottomNavVoiceWrap:{flex:1,height:64,alignItems:'center',justifyContent:'center',marginTop:-13},bottomNavVoice:{width:48,height:48,borderRadius:18,alignItems:'center',justifyContent:'center',borderWidth:3,borderColor:'#F4F6FA',elevation:5},bottomNavVoiceIcon:{fontSize:21,color:'#fff'},
  header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12,gap:8},headerActions:{flexDirection:'row',alignItems:'center',gap:7},themeButton:{width:36,height:36,borderWidth:1,borderRadius:18,alignItems:'center',justifyContent:'center',padding:0},themeButtonText:{fontSize:21,fontWeight:'800',lineHeight:25},brandRow:{flexDirection:'row',alignItems:'center'},
  logo:{width:42,height:42,borderRadius:13,overflow:'hidden',backgroundColor:'#0D1B2A',alignItems:'center',justifyContent:'center'},logoImage:{width:42,height:42},
  primaryButton:{backgroundColor:'#176B55',paddingHorizontal:12,paddingVertical:10,borderRadius:10},primaryButtonText:{color:'#fff',fontSize:12,fontWeight:'700'},homeVoiceButton:{width:46,height:46,justifyContent:'center',alignItems:'center',backgroundColor:'#176B55',borderRadius:23},homeVoiceButtonText:{color:'#fff',fontSize:23,fontWeight:'900'},homeVoiceStatus:{borderWidth:1,borderRadius:10,paddingHorizontal:12,paddingVertical:10,marginBottom:10},homeVoiceStatusTitle:{fontSize:13,fontWeight:'900'},homeVoiceStatusText:{fontSize:12,lineHeight:17,marginTop:3},
  googleHeaderButton:{width:36,height:36,alignItems:'center',justifyContent:'center',borderRadius:10,borderWidth:1,position:'relative'},googleHeaderIcon:{fontSize:22,fontWeight:'900',color:'#4285F4'},googleStatusDot:{position:'absolute',right:3,bottom:3,width:7,height:7,borderRadius:4,borderWidth:1.5,borderColor:'#fff'},
  settingsModalCard:{width:'100%',maxWidth:520,maxHeight:'90%',backgroundColor:'#fff',borderRadius:18,padding:20},settingsSectionTitle:{fontSize:14,fontWeight:'900',marginTop:8,marginBottom:8},settingsAddRow:{flexDirection:'row',alignItems:'center',gap:8},settingsAddButton:{backgroundColor:'#176B55',paddingHorizontal:13,paddingVertical:12,borderRadius:9},settingsAddText:{color:'#fff',fontSize:12,fontWeight:'800'},settingsItem:{gap:10,padding:12,borderWidth:1,borderRadius:14,marginBottom:10},settingsItemHeader:{flexDirection:'row',alignItems:'center',gap:11,minHeight:44},settingsItemName:{flex:1,fontSize:14,fontWeight:'800',lineHeight:20},settingsItemMeta:{flexDirection:'row',alignItems:'center',gap:6},settingsItemDivider:{height:1,backgroundColor:'#8994A333',marginTop:1},settingsItemActions:{flexDirection:'row',alignItems:'center',justifyContent:'center',alignSelf:'stretch',gap:8,flexWrap:'wrap'},settingsEditInput:{flex:1,minWidth:60,borderWidth:1,borderRadius:9,paddingHorizontal:10,paddingVertical:8,fontSize:14},settingsActionButton:{minHeight:40,minWidth:112,justifyContent:'center',alignItems:'center',paddingHorizontal:12,paddingVertical:8,borderWidth:1,borderRadius:10},settingsActionButtonText:{fontSize:12,fontWeight:'800'},settingsSaveAction:{minHeight:40,minWidth:112,justifyContent:'center',alignItems:'center',paddingHorizontal:12,paddingVertical:8,borderRadius:10,backgroundColor:'#176B55'},settingsSaveActionText:{fontSize:13,fontWeight:'800',color:'#FFFFFF'},settingsHint:{fontSize:11,lineHeight:16,marginTop:14},directoryChoices:{flexDirection:'row',flexWrap:'nowrap',gap:7,marginTop:2},directoryChoice:{flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,borderRadius:8,paddingHorizontal:10,paddingVertical:8},schoolColorDot:{width:9,height:9,borderRadius:5},
  calendarModalCard:{width:'100%',maxWidth:440,maxHeight:'85%',backgroundColor:'#fff',borderRadius:18,padding:20},calendarModalHint:{fontSize:12,lineHeight:18,marginBottom:12},calendarEmpty:{fontSize:13,textAlign:'center',paddingVertical:24},calendarOption:{flexDirection:'row',alignItems:'center',gap:12,padding:13,borderWidth:1,borderRadius:10,marginBottom:8},calendarOptionTitle:{fontSize:13,fontWeight:'800'},calendarOptionMeta:{fontSize:10,marginTop:4},calendarSelected:{fontSize:18,fontWeight:'900',color:'#176B55'},calendarModalActions:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:10,gap:8},calendarDisconnectButton:{paddingHorizontal:12,paddingVertical:9,borderRadius:8,borderWidth:1},calendarDisconnectText:{fontSize:11,fontWeight:'800',color:'#C2413B'},calendarRefreshButton:{alignSelf:'flex-end',paddingHorizontal:13,paddingVertical:9,borderRadius:8,borderWidth:1},calendarRefreshText:{fontSize:11,fontWeight:'800'},
  datePanel:{backgroundColor:'#fff',borderRadius:13,padding:11,borderWidth:1,borderColor:'#E7EBF1',marginBottom:10},
  dateControls:{flexDirection:'row',alignItems:'center',gap:8},arrowButton:{width:34,height:34,borderRadius:9,backgroundColor:'#F1F4F8',alignItems:'center',justifyContent:'center'},arrowText:{fontSize:25,color:'#334155',lineHeight:29},
  dateTextWrap:{flex:1},dateTitle:{fontSize:14,fontWeight:'800',color:'#172438',textTransform:'capitalize'},dateSubtitle:{fontSize:10,color:'#8A96A6',marginTop:1},
  todayButton:{borderWidth:1,borderColor:'#DDE4EC',paddingHorizontal:12,paddingVertical:8,borderRadius:9},todayText:{fontSize:12,fontWeight:'700',color:'#344256'},
  stats:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:9,paddingTop:7,borderTopWidth:1,borderTopColor:'#EEF1F5',gap:5},stat:{flex:1},statLabel:{fontSize:8,fontWeight:'800',letterSpacing:0.6,color:'#929EAD'},statValue:{fontSize:14,fontWeight:'800',color:'#1C2B40',marginTop:2},statDivider:{width:1,height:24,backgroundColor:'#E9EDF2'},
  monthStats:{marginTop:9,paddingTop:8,borderTopWidth:1,gap:7},monthHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},monthTitle:{fontSize:9,fontWeight:'900',letterSpacing:0.5},monthCounts:{fontSize:10,fontWeight:'700'},monthValues:{flexDirection:'row',alignItems:'center',gap:8},monthValue:{fontSize:13,fontWeight:'800',marginTop:2},
  calendarHeader:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',marginBottom:10},sectionTitle:{fontSize:17,fontWeight:'800',color:'#172438'},hint:{fontSize:11,color:'#8A96A6'},
  calendarShell:{flex:1,minHeight:0,flexShrink:1,backgroundColor:'#fff',borderRadius:14,borderWidth:1,borderColor:'#E7EBF1',overflow:'hidden'},timelineScroll:{flex:1},hourRow:{position:'absolute',left:0,right:0,flexDirection:'row',alignItems:'flex-start'},hourLabel:{width:68,textAlign:'right',paddingRight:13,paddingTop:0,fontSize:11,color:'#8793A3',fontWeight:'600'},hourLine:{flex:1,borderTopWidth:1,borderTopColor:'#EDF0F4',height:1},
  lessonCard:{position:'absolute',right:12,borderLeftWidth:4,borderRadius:8,paddingHorizontal:10,paddingVertical:4,overflow:'hidden'},lessonTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},lessonTime:{fontSize:10,fontWeight:'800'},lessonSchool:{fontSize:10,color:'#5F6D7E',fontWeight:'600'},lessonStudent:{fontSize:13,fontWeight:'800',color:'#172438',marginTop:2},lessonType:{fontSize:10,color:'#536174',marginTop:1},lessonComment:{fontSize:9,color:'#64748B',marginTop:1},
  footer:{height:34,flexDirection:'row',alignItems:'center',gap:7},legendDot:{width:8,height:8,borderRadius:4,backgroundColor:'#176B55'},footerText:{fontSize:10,color:'#7C8999'},footerRight:{marginLeft:'auto',fontSize:10,color:'#A0AAB7'},
  modalBackdrop:{flex:1,backgroundColor:'rgba(12,23,38,0.48)',justifyContent:'center',alignItems:'center',padding:16},modalCard:{width:'100%',maxWidth:480,maxHeight:'92%',backgroundColor:'#fff',borderRadius:18,padding:20},voicePanel:{borderWidth:1,borderRadius:12,padding:12,marginBottom:8},voiceButton:{minHeight:48,borderRadius:10,alignItems:'center',justifyContent:'center',paddingHorizontal:14},voiceButtonText:{color:'#fff',fontSize:15,fontWeight:'800'},voiceHint:{fontSize:12,lineHeight:18,marginTop:8},voiceTranscript:{fontSize:13,lineHeight:19,marginTop:8},voiceMessage:{fontSize:12,fontWeight:'700',marginTop:6},modalHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:14},modalEyebrow:{fontSize:9,fontWeight:'800',letterSpacing:1.4,color:'#176B55'},modalTitle:{fontSize:21,fontWeight:'800',color:'#172438',marginTop:3},closeButton:{fontSize:30,color:'#8390A0',paddingHorizontal:6},
  fieldLabel:{fontSize:11,fontWeight:'700',color:'#526174',marginBottom:6,marginTop:10},input:{borderWidth:1,borderColor:'#DDE4EC',borderRadius:9,paddingHorizontal:12,paddingVertical:10,fontSize:14,color:'#172438',backgroundColor:'#FBFCFD'},fieldRow:{flexDirection:'row',gap:12},
  studentSuggestions:{borderWidth:1,borderRadius:9,marginTop:5,overflow:'hidden'},studentSuggestion:{paddingHorizontal:12,paddingVertical:9,borderBottomWidth:1,borderBottomColor:'#E7EBF1'},studentSuggestionName:{fontSize:13,fontWeight:'700'},studentSuggestionPhone:{fontSize:11,marginTop:2},suggestionsPanel:{marginTop:12,padding:12,borderRadius:10,backgroundColor:'#EAF5F0',borderWidth:1,borderColor:'#B8DDCB'},suggestionsTitle:{fontSize:12,fontWeight:'800',color:'#174D3D'},suggestionsRow:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:9},suggestionButton:{backgroundColor:'#176B55',paddingHorizontal:14,paddingVertical:9,borderRadius:8},suggestionText:{fontSize:13,fontWeight:'800',color:'#FFFFFF'},suggestionsHint:{fontSize:10,color:'#547467',marginTop:7},copyDateRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,borderWidth:1,borderColor:'#DDE4EC',borderRadius:9,padding:6},copyDateButton:{width:34,height:34,borderRadius:8,alignItems:'center',justifyContent:'center'},copyDateButtonText:{fontSize:24,fontWeight:'700'},copyDateText:{flex:1,textAlign:'center',fontSize:12,fontWeight:'700',textTransform:'capitalize'},historyActionButton:{minHeight:38,justifyContent:'center',alignItems:'center',paddingHorizontal:12,paddingVertical:9,borderRadius:9,borderWidth:1},editActions:{flexDirection:'row',alignItems:'center',gap:2},copyButton:{paddingHorizontal:10,paddingVertical:11,borderRadius:9,backgroundColor:'#EAF5F0'},copyButtonText:{color:'#176B55',fontWeight:'800',fontSize:12},modalActions:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginTop:16,gap:10},saveButton:{backgroundColor:'#176B55',paddingHorizontal:16,paddingVertical:12,borderRadius:10},saveText:{color:'#fff',fontWeight:'800',fontSize:12},deleteButton:{paddingHorizontal:12,paddingVertical:11},deleteText:{color:'#C2413B',fontWeight:'700',fontSize:12}
});