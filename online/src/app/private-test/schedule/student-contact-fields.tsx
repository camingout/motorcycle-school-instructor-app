"use client";

import { useState } from "react";
import { usePreferences } from "../../preferences-provider";

type Country = {
  iso: string; name: string; flag: string; dial: string; groups: number[]; trunk?: string;
};

const countries: Country[] = [
  { iso: "UA", name: "Україна", flag: "🇺🇦", dial: "380", groups: [1, 2, 3, 2, 2], trunk: "0" },
  { iso: "PL", name: "Польща", flag: "🇵🇱", dial: "48", groups: [3, 3, 3] },
  { iso: "DE", name: "Німеччина", flag: "🇩🇪", dial: "49", groups: [3, 3, 4], trunk: "0" },
  { iso: "GB", name: "Велика Британія", flag: "🇬🇧", dial: "44", groups: [4, 6], trunk: "0" },
  { iso: "US", name: "США", flag: "🇺🇸", dial: "1", groups: [3, 3, 4] },
  { iso: "CA", name: "Канада", flag: "🇨🇦", dial: "1", groups: [3, 3, 4] },
  { iso: "CZ", name: "Чехія", flag: "🇨🇿", dial: "420", groups: [3, 3, 3] },
  { iso: "SK", name: "Словаччина", flag: "🇸🇰", dial: "421", groups: [3, 3, 3] },
  { iso: "RO", name: "Румунія", flag: "🇷🇴", dial: "40", groups: [3, 3, 3], trunk: "0" },
  { iso: "MD", name: "Молдова", flag: "🇲🇩", dial: "373", groups: [2, 3, 3] },
  { iso: "FR", name: "Франція", flag: "🇫🇷", dial: "33", groups: [1, 2, 2, 2, 2], trunk: "0" },
  { iso: "IT", name: "Італія", flag: "🇮🇹", dial: "39", groups: [3, 3, 4] },
  { iso: "ES", name: "Іспанія", flag: "🇪🇸", dial: "34", groups: [3, 3, 3] },
  { iso: "NL", name: "Нідерланди", flag: "🇳🇱", dial: "31", groups: [2, 3, 4], trunk: "0" },
  { iso: "BE", name: "Бельгія", flag: "🇧🇪", dial: "32", groups: [3, 2, 2, 2], trunk: "0" },
  { iso: "AT", name: "Австрія", flag: "🇦🇹", dial: "43", groups: [3, 3, 4], trunk: "0" },
  { iso: "CH", name: "Швейцарія", flag: "🇨🇭", dial: "41", groups: [2, 3, 2, 2], trunk: "0" },
  { iso: "PT", name: "Португалія", flag: "🇵🇹", dial: "351", groups: [3, 3, 3] },
  { iso: "TR", name: "Туреччина", flag: "🇹🇷", dial: "90", groups: [3, 3, 2, 2], trunk: "0" },
  { iso: "GE", name: "Грузія", flag: "🇬🇪", dial: "995", groups: [3, 2, 2, 2] },
];

function formatDigits(digits: string, groups: number[]) {
  let offset = 0;
  const parts: string[] = [];
  for (const size of groups) {
    if (offset >= digits.length) break;
    parts.push(digits.slice(offset, offset + size));
    offset += size;
  }
  if (offset < digits.length) parts.push(digits.slice(offset));
  return parts.join(" ");
}

export function StudentContactFields({
  phone, onPhoneChange, telegram, onTelegramChange,
}: {
  phone: string;
  onPhoneChange: (value: string) => void;
  telegram: string;
  onTelegramChange: (value: string) => void;
}) {
  const { t } = usePreferences();
  const [countryIso, setCountryIso] = useState(() => countries.filter(item => phone.startsWith(`+${item.dial}`)).sort((a, b) => b.dial.length - a.dial.length)[0]?.iso ?? "UA");
  const country = countries.find(item => item.iso === countryIso) ?? countries[0];
  const localDigits = phone.startsWith("+") ? phone.slice(country.dial.length + 1) : "";
  const displayDigits = country.trunk && localDigits && !localDigits.startsWith(country.trunk)
    ? country.trunk + localDigits : localDigits;
  const handlePhone = (value: string) => {
    let digits = value.replace(/\D/g, "").slice(0, country.groups.reduce((sum, size) => sum + size, 0));
    if (country.trunk && digits.startsWith(country.trunk)) digits = digits.slice(country.trunk.length);
    onPhoneChange(digits ? `+${country.dial}${digits}` : "");
  };

  return <>
    <label style={{ display: "grid", gap: 6 }}>
      {t("Телефон")}
      <span style={{ display: "grid", gridTemplateColumns: "minmax(132px, 0.9fr) minmax(0, 1.5fr)", gap: 8 }}>
        <select aria-label={t("Країна телефону")} value={countryIso} onChange={event => { setCountryIso(event.target.value); onPhoneChange(""); }} style={{ minWidth: 0, width: "100%" }}>
          {countries.map(item => <option key={item.iso} value={item.iso}>{item.flag} {t(item.name)} (+{item.dial})</option>)}
        </select>
        <input type="tel" inputMode="numeric" autoComplete="tel-national" value={formatDigits(displayDigits, country.groups)}
          placeholder={formatDigits("0".repeat(country.groups.reduce((a, b) => a + b, 0)), country.groups)}
          onChange={event => handlePhone(event.target.value)} style={{ minWidth: 0, width: "100%" }} />
      </span>
    </label>
    <label>{t("Telegram")}<input type="text" value={telegram} maxLength={64} placeholder={t("@username або t.me/username")}
      onChange={event => onTelegramChange(event.target.value)} style={{ display: "block", width: "100%", marginTop: 6 }} /></label>
  </>;
}
