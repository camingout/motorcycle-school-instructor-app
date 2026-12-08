"use client";
import { createContext,useContext,useEffect,useMemo,useState } from "react";
type Language="uk"|"en"; type Theme="light"|"dark";
type Preferences={language:Language;theme:Theme;setLanguage:(v:Language)=>void;setTheme:(v:Theme)=>void};
const Context=createContext<Preferences|null>(null);
export function PreferencesProvider({children}:{children:React.ReactNode}){
 const [language,setLanguage]=useState<Language>("uk"),[theme,setTheme]=useState<Theme>("light");
 useEffect(()=>{const l=localStorage.getItem("instructor-pro-language"),t=localStorage.getItem("instructor-pro-theme");if(l==="uk"||l==="en")setLanguage(l);if(t==="light"||t==="dark")setTheme(t)},[]);
 useEffect(()=>{document.documentElement.lang=language;document.documentElement.dataset.theme=theme;localStorage.setItem("instructor-pro-language",language);localStorage.setItem("instructor-pro-theme",theme)},[language,theme]);
 const value=useMemo(()=>({language,theme,setLanguage,setTheme}),[language,theme]);
 return <Context.Provider value={value}>{children}<div className="ip-preference-controls" aria-label="Appearance and language">
 <button type="button" onClick={()=>setTheme(theme==="dark"?"light":"dark")} aria-label={theme==="dark"?(language==="uk"?"Увімкнути світлу тему":"Switch to light theme"):(language==="uk"?"Увімкнути темну тему":"Switch to dark theme")}><span aria-hidden="true">{theme==="dark"?"☀":"☾"}</span>{theme==="dark"?(language==="uk"?"Світла":"Light"):(language==="uk"?"Темна":"Dark")}</button>
 <button type="button" onClick={()=>setLanguage(language==="uk"?"en":"uk")} aria-label={language==="uk"?"Switch to English":"Перемкнути на українську"}>{language==="uk"?"EN":"УКР"}</button></div></Context.Provider>;
}
export function usePreferences(){const value=useContext(Context);if(!value)throw new Error("PreferencesProvider is missing");return value}
