import React, { useId } from "react";
import { AvatarStyle } from "@/types/spatialLounge";

interface MeadowAvatarProps {
  avatar: AvatarStyle;
  isTalking?: boolean;
  className?: string;
}

type Palette = { light: string; base: string; deep: string; belly: string; accent: string };

const PALETTES: Record<AvatarStyle, Palette> = {
  "dino-green": { light: "#b9ecb4", base: "#74c98a", deep: "#3f9a6b", belly: "#f1fbe2", accent: "#f7c765" },
  "dino-blue": { light: "#bfe3fb", base: "#76b6ea", deep: "#4382c4", belly: "#eef8ff", accent: "#ffd58a" },
  "dino-red": { light: "#ffc9bd", base: "#f08a80", deep: "#c9545c", belly: "#fff1e8", accent: "#ffcf78" },
  "fox-amber": { light: "#ffcf96", base: "#f39c52", deep: "#cf6a2c", belly: "#fff6ea", accent: "#5a3526" },
  "owl-violet": { light: "#d9c6f7", base: "#a487dc", deep: "#7354b4", belly: "#f8f1ff", accent: "#f5b553" },
  "panda-emerald": { light: "#ffffff", base: "#f4f1ec", deep: "#39404f", belly: "#ffffff", accent: "#7fc6a4" },
};

const INK = "#2b2438";

/**
 * The six lounge characters, drawn on one shared skeleton: same proportions, same light
 * from the upper left, same eyes. Each species only adds what makes it itself, so a dino
 * and a fox standing together look like they belong to the same story.
 */
export const MeadowAvatar: React.FC<MeadowAvatarProps> = ({ avatar, isTalking = false, className }) => {
  const id = useId().replace(/:/g, "");
  const kind = avatar.split("-")[0];
  const c = PALETTES[avatar] ?? PALETTES["panda-emerald"];
  const fur = `url(#${id}f)`;
  const isPanda = kind === "panda";
  const isOwl = kind === "owl";
  const limb = isPanda ? c.deep : fur;

  return (
    <svg className={className} viewBox="0 0 72 72" fill="none" aria-hidden>
      <defs>
        <radialGradient id={`${id}f`} cx="0.36" cy="0.26" r="0.85">
          <stop offset="0" stopColor={c.light} />
          <stop offset="0.55" stopColor={c.base} />
          <stop offset="1" stopColor={isPanda ? "#d9d3ca" : c.deep} />
        </radialGradient>
      </defs>

      {/* Tail, behind everything */}
      {kind === "dino" && <path d="M47 57c9 3 15-1 17-9 .5-2 3-1.600 3 .5C67 60 57 67 46 63Z" fill={c.deep} />}
      {kind === "fox" && (
        <>
          <path d="M46 58c8 6 20 1 19-12-.2-3-3-4-5-2-4 4-8 4-14 8Z" fill={fur} />
          <path d="M65 46c-.2-3-3-4-5-2-1.700 1.700-3.400 2.700-5.200 3.700C57 51 61 53 64.300 52c.6-1.800.9-3.800.7-6Z" fill={c.belly} />
        </>
      )}

      {/* Ears, crests and tufts */}
      {kind === "dino" && (
        <g fill={c.accent}>
          <path d="M30 13.500 34.400 4.800c.7-1.400 2.500-1.400 3.200 0L42 13.500Z" />
          <path d="m17.500 20.500 1.300-8.800c.2-1.500 1.900-2.200 3.100-1.200l7.100 5.500Z" />
          <path d="m54.500 20.500-1.300-8.800c-.2-1.500-1.900-2.200-3.100-1.200L43 16Z" />
        </g>
      )}
      {kind === "fox" && (
        <>
          <path d="M16 25 14.500 7.500c-.2-2 1.900-3 3.500-1.800L33 16Z" fill={c.deep} />
          <path d="M56 25 57.500 7.500c.2-2-1.900-3-3.500-1.800L39 16Z" fill={c.deep} />
          <path d="M19 21 18 11l8.500 6ZM53 21l1-10-8.500 6Z" fill="#ffd9c7" />
        </>
      )}
      {isOwl && (
        <>
          <path d="M16.500 24 13 8.500c-.4-1.800 1.400-3 2.900-2L31 15Z" fill={c.deep} />
          <path d="M55.500 24 59 8.500c.4-1.800-1.400-3-2.900-2L41 15Z" fill={c.deep} />
        </>
      )}
      {isPanda && (
        <g fill={c.deep}>
          <circle cx="19" cy="14.500" r="7.500" />
          <circle cx="53" cy="14.500" r="7.500" />
          <circle cx="19.500" cy="15.500" r="3.600" fill="#616a7d" />
          <circle cx="52.500" cy="15.500" r="3.600" fill="#616a7d" />
        </g>
      )}

      {/* Body */}
      <ellipse cx="29" cy="65" rx="6" ry="3.800" fill={isOwl ? c.accent : c.deep} />
      <ellipse cx="43" cy="65" rx="6" ry="3.800" fill={isOwl ? c.accent : c.deep} />
      <ellipse cx="36" cy="53" rx="15.500" ry="12.500" fill={limb} />
      <ellipse cx="36" cy="55" rx="9.500" ry="9" fill={c.belly} opacity="0.95" />
      {isOwl && (
        <path
          d="M31 53q2.500 2.500 5 0 2.500 2.500 5 0M33 58q1.500 1.800 3 0 1.500 1.800 3 0"
          stroke={c.base}
          strokeWidth="1.300"
          strokeLinecap="round"
        />
      )}
      <ellipse cx="21.500" cy="52" rx={isOwl ? 5 : 4} ry={isOwl ? 9 : 6.500} transform="rotate(22 21.5 52)" fill={isPanda || isOwl ? c.deep : fur} />
      <ellipse cx="50.500" cy="52" rx={isOwl ? 5 : 4} ry={isOwl ? 9 : 6.500} transform="rotate(-22 50.5 52)" fill={isPanda || isOwl ? c.deep : c.base} />

      {/* Head */}
      <ellipse cx="36" cy="30" rx="22" ry="19.500" fill={fur} />
      <ellipse cx="28" cy="19" rx="9" ry="4.500" transform="rotate(-20 28 19)" fill="#fff" opacity="0.28" />

      {/* Face markings */}
      {kind === "dino" && (
        <>
          <ellipse cx="36" cy="39" rx="12.500" ry="7.500" fill={c.belly} opacity="0.9" />
          <circle cx="33.200" cy="35.600" r="0.900" fill={c.deep} />
          <circle cx="38.800" cy="35.600" r="0.900" fill={c.deep} />
        </>
      )}
      {kind === "fox" && (
        <path d="M14.600 34c6-3.500 13-1.500 21.400 3.500 8.400-5 15.400-7 21.400-3.500C55.500 43.500 46.500 49.500 36 49.500S16.500 43.500 14.600 34Z" fill={c.belly} />
      )}
      {isOwl && (
        <g fill={c.belly}>
          <circle cx="27" cy="31" r="10.500" />
          <circle cx="45" cy="31" r="10.500" />
        </g>
      )}
      {isPanda && (
        <g fill={c.deep}>
          <ellipse cx="27" cy="32" rx="6" ry="7.200" transform="rotate(24 27 32)" />
          <ellipse cx="45" cy="32" rx="6" ry="7.200" transform="rotate(-24 45 32)" />
        </g>
      )}

      {/* Eyes */}
      <g className="mdw-blink">
        {isOwl && (
          <g fill={c.accent}>
            <circle cx="28" cy="31.500" r="5.600" />
            <circle cx="44" cy="31.500" r="5.600" />
          </g>
        )}
        <ellipse cx="28" cy="31.500" rx={isPanda ? 2.700 : 3.200} ry={isPanda ? 3 : 3.900} fill={isPanda ? "#fff" : INK} />
        <ellipse cx="44" cy="31.500" rx={isPanda ? 2.700 : 3.200} ry={isPanda ? 3 : 3.900} fill={isPanda ? "#fff" : INK} />
        {isPanda && (
          <g fill={INK}>
            <circle cx="28.400" cy="31.900" r="1.900" />
            <circle cx="43.600" cy="31.900" r="1.900" />
          </g>
        )}
        <g fill="#fff">
          <circle cx="29.200" cy="30" r={isPanda ? 0.700 : 1.200} />
          <circle cx="45.200" cy="30" r={isPanda ? 0.700 : 1.200} />
        </g>
      </g>

      {/* Cheeks */}
      <ellipse cx="20.500" cy="38" rx="3.600" ry="2.200" fill="#ff8c9b" opacity="0.5" />
      <ellipse cx="51.500" cy="38" rx="3.600" ry="2.200" fill="#ff8c9b" opacity="0.5" />

      {/* Nose, beak and mouth */}
      {isOwl ? (
        <path className={isTalking ? "mdw-talk" : undefined} d="M36 34.500c2.200 0 3.600 1.300 2.900 2.900L36.800 41c-.4.700-1.200.7-1.600 0l-2.100-3.600c-.7-1.600.7-2.900 2.900-2.900Z" fill="#ef9a36" />
      ) : (
        <>
          {kind !== "dino" && <ellipse cx="36" cy="37" rx="2.500" ry="1.800" fill={INK} />}
          {isTalking ? (
            <ellipse className="mdw-talk" cx="36" cy="42" rx="3.400" ry="2.900" fill="#a8384c" />
          ) : (
            <path d="M32.500 40.300q1.750 2.400 3.500 0 1.750 2.400 3.500 0" stroke={INK} strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </>
      )}
    </svg>
  );
};

export default MeadowAvatar;
