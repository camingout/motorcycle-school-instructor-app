import AsyncStorage from '@react-native-async-storage/async-storage';
import uk from './uk';
import en from './en';
import ru from './ru';

export type UiLanguage = 'uk' | 'en' | 'ru';
export const UI_LANGUAGE_KEY = 'moto-instructor-ui-language-v1';
const dictionaries = { uk, en, ru };
let currentLanguage: UiLanguage = 'uk';

export const setLocale = (language: UiLanguage) => { currentLanguage = language; };
export const getLocale = () => currentLanguage === 'uk' ? 'uk-UA' : currentLanguage === 'ru' ? 'ru-RU' : 'en-US';
export const t = (value: string): string => {
  if (currentLanguage === 'uk' || !value) return value;
  const dictionary = dictionaries[currentLanguage] as Record<string, string>;
  if (dictionary[value] !== undefined) return dictionary[value];
  if (value.startsWith('Тема: ') && value.endsWith('. Натисніть, щоб змінити')) {
    const suffix = '. Натисніть, щоб змінити';
    return (dictionary['Тема: '] || 'Theme: ') + value.slice('Тема: '.length, -suffix.length) + (dictionary['Натисніть, щоб змінити'] || 'Tap to change');
  }
  const dynamicPrefixes = ['Разові заняття · ','Разові заняття: ','Колір ','Google Calendar: ','Заплановано: ', 'МІСЯЦЬ · ', 'Перетин із заняттям о ', 'Змінити статус на «', 'У цього учня вже є активний курс «', 'Розпізнано: ', 'Тема: ', 'Не вдалося запустити розпізнавання. Перевір дозвіл мікрофона та сервіс Google.'];
  for (const prefix of dynamicPrefixes) {
    if (value.startsWith(prefix) && dictionary[prefix] !== undefined) return dictionary[prefix] + value.slice(prefix.length);
  }
  const monthCounts = value.match(/^Проведено: (\d+) · Заплановано: (\d+)$/);
  if (monthCounts) return `${dictionary['Проведено']}: ${monthCounts[1]} · ${dictionary['Заплановано']}: ${monthCounts[2]}`;
  const durationLabel = value.match(/^Тривалість заняття: (\d+) хв\. Час можна змінити вручну\.$/);
  if (durationLabel) return `${dictionary['Тривалість заняття: ']}${durationLabel[1]} ${currentLanguage === 'en' ? 'min' : 'мин'}. ${dictionary['Час можна змінити вручну.']}`;
  const suffixes: Array<[string, string]> = [
    [' · картка', 'картка'],
    [' · Основний', '· Основний'],
    [' · неактивна', ' · неактивна'],
    [' · неактивний', ' · неактивний'],
  ];
  for (const [suffix, key] of suffixes) {
    if (value.endsWith(suffix) && dictionary[key] !== undefined) {
      const separator = key === 'картка' ? ' · ' : key === '· Основний' ? ' ' : '';
      return value.slice(0, -suffix.length) + separator + dictionary[key];
    }
  }
  const paidLessons = value.match(/^Оплачено занять \(із (\d+)\)$/);
  if (paidLessons) return `${dictionary['Оплачено занять'] || 'Paid lessons'} (${currentLanguage === 'en' ? 'of' : 'из'} ${paidLessons[1]})`;
  const courseLength = value.match(/ · (\d+) занять$/);
  if (courseLength) return value.replace(/ · (\d+) занять$/, ` · ${courseLength[1]} ${dictionary['занять']}`);
  const durationMatch = value.match(/^(\d{2}:\d{2}) · (\d+) хв$/);
  if (durationMatch) return `${durationMatch[1]} · ${durationMatch[2]} ${currentLanguage === 'en' ? 'min' : 'мин'}`;
  if (value.startsWith('Оплачено занять (із ') && value.endsWith(')')) return (dictionary['Оплачено занять'] || 'Paid lessons') + value.slice('Оплачено занять'.length);
  return value;
};
export const getDeviceUiLanguage = (): UiLanguage => {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    if (locale.startsWith('uk')) return 'uk';
    if (locale.startsWith('ru')) return 'ru';
    return 'en';
  } catch { return 'en'; }
};
export const loadUiLanguage = async (): Promise<UiLanguage | null> => {
  try {
    const saved = await AsyncStorage.getItem(UI_LANGUAGE_KEY);
    return saved === 'uk' || saved === 'en' || saved === 'ru' ? saved : null;
  } catch { return null; }
};
export const saveUiLanguage = async (language: UiLanguage) => {
  try { await AsyncStorage.setItem(UI_LANGUAGE_KEY, language); } catch { /* keep the in-memory selection */ }
};
