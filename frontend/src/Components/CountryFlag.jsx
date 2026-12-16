import * as flags from "country-flag-icons/react/3x2";

const regions = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
const special = { XW: "Worldwide", XE: "Europe", XU: "Unknown", ZZ: "Unknown", SU: "Soviet Union", YU: "Yugoslavia", CS: "Serbia and Montenegro", DD: "East Germany" };

function countryCode(value) {
  const code = value?.trim().toUpperCase();
  return code === "UK" ? "GB" : code;
}

export function countryName(value) {
  const code = countryCode(value);
  if (!code || code === "GLOBAL") return "Worldwide";
  if (!/^[A-Z]{2}$/.test(code)) return value;
  return special[code] || regions.of(code) || "Unknown";
}

export default function CountryFlag({ country }) {
  const code = countryCode(country);
  const name = countryName(country);
  if (!/^[A-Z]{2}$/.test(code)) return name;
  const Flag = flags[code];
  return Flag ? (
    <Flag role="img" aria-label={name} title={name}
      className="inline-block w-[21px] h-[14px] shrink-0 rounded-[2px] align-middle ring-1 ring-black/10" />
  ) : name;
}
