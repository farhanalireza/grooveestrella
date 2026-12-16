import * as flags from "country-flag-icons/react/3x2";
import { placeLabel } from "@/lib/places";

export default function CountryFlag({ country }) {
  const { name, prefix, code } = placeLabel(country);
  const Flag = flags[code];
  return (
    <span className="normal-case whitespace-normal [overflow-wrap:anywhere]">
      {prefix && `${prefix} `}{name}
      {Flag && <>{"\u00a0"}<Flag aria-hidden="true"
        className="inline-block w-[21px] h-[14px] shrink-0 rounded-[2px] align-middle ring-1 ring-black/10" /></>}
    </span>
  );
}
