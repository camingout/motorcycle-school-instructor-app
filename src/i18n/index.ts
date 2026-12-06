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
  const dynamicPrefixes = ['Заплановано: ', 'Проведено: ', 'МІСЯЦЬ · ', 'Перетин із заняттям о ', 'Змінити статус на «', 'У цього учня вже є активний курс «', 'Тривалість заняття: ', 'Розпізнано: ', 'Тема: '];
  for (const prefix of dynamicPrefixes) {
    if (value.startsWith(prefix) && dictionary[prefix] !== undefined) return dictionary[prefix] + value.slice(prefix.length);
  }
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
