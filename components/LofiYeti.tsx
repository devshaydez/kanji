"use client";

/**
 * Lofi the Yeti as a code-drawn animated character, based on the
 * supplied logo look: cream and lavender fur, blue face, hands and
 * feet, small horns, and a warm open book. No static logo image.
 * Walking moves the legs, arms, book and scarf; the cold breeze
 * flutters the scarf tail and fur tufts even at rest.
 */
export default function LofiYeti({
  walking = false,
  celebrating = false,
  windy = true,
  className = "",
  label = "Lofi the Yeti",
}: {
  walking?: boolean;
  celebrating?: boolean;
  windy?: boolean;
  className?: string;
  label?: string;
}) {
  return (
    <svg
      className={`lofi-yeti ${walking ? "walking" : ""} ${celebrating ? "celebrating" : ""} ${windy ? "windy" : ""} ${className}`}
      viewBox="0 0 140 150"
      role="img"
      aria-label={label}
    >
      <ellipse className="lofi-shadow" cx="70" cy="142" rx="34" ry="6" />
      {windy && (
        <g className="lofi-wind" aria-hidden="true">
          <path d="M4 38 C22 34 34 40 48 36" />
          <path d="M0 66 C18 62 30 68 44 64" />
          <path d="M92 30 C106 26 118 32 134 28" />
        </g>
      )}
      <g className="lofi-leg lofi-leg-left">
        <path d="M52 118 C50 128 48 134 44 139" />
        <ellipse cx="43" cy="140" rx="13" ry="6" />
      </g>
      <g className="lofi-leg lofi-leg-right">
        <path d="M88 118 C90 128 92 134 96 139" />
        <ellipse cx="97" cy="140" rx="13" ry="6" />
      </g>
      <path
        className="lofi-body"
        d="M38 58 C24 72 24 104 38 122 C50 136 90 136 102 122 C116 104 116 72 102 58 C88 45 52 45 38 58 Z"
      />
      <path
        className="lofi-belly"
        d="M49 78 C42 94 46 116 58 124 C66 129 76 129 84 124 C96 116 99 94 92 78 C80 68 60 68 49 78 Z"
      />
      <g className="lofi-fur" aria-hidden="true">
        <path className="fur-tuft tuft-a" d="M34 70 l-11 5 10 6" />
        <path className="fur-tuft tuft-b" d="M106 70 l11 5 -10 6" />
        <path className="fur-tuft tuft-c" d="M42 112 l-10 7 12 3" />
        <path className="fur-tuft tuft-d" d="M98 112 l10 7 -12 3" />
      </g>
      <g className="lofi-arm lofi-arm-left">
        <path d="M42 76 C30 86 30 100 40 108" />
        <circle cx="41" cy="109" r="8" />
      </g>
      <g className="lofi-arm lofi-arm-right">
        <path d="M98 76 C110 86 110 100 100 108" />
        <circle cx="99" cy="109" r="8" />
      </g>
      <g className="lofi-book">
        <path className="book-cover" d="M36 94 L69 86 L69 120 L36 127 Z" />
        <path className="book-cover" d="M104 94 L71 86 L71 120 L104 127 Z" />
        <path className="book-page" d="M41 96 L67 90 L67 116 L41 121 Z" />
        <path className="book-page" d="M99 96 L73 90 L73 116 L99 121 Z" />
        <path className="book-lines" d="M46 100 L62 96 M46 106 L62 102 M46 112 L58 109 M78 96 L94 100 M78 102 L94 106 M82 109 L94 112" />
        <path className="book-glow" d="M70 82 C62 74 52 74 45 79 M70 82 C78 74 88 74 95 79" />
      </g>
      <g className="lofi-head">
        <path className="lofi-horn" d="M43 28 C34 18 35 8 42 3 C46 12 48 20 50 27 Z" />
        <path className="lofi-horn" d="M97 28 C106 18 105 8 98 3 C94 12 92 20 90 27 Z" />
        <circle className="lofi-ear" cx="39" cy="43" r="9" />
        <circle className="lofi-ear" cx="101" cy="43" r="9" />
        <path
          className="lofi-head-fur"
          d="M70 9 C91 9 104 25 103 45 C102 64 88 77 70 77 C52 77 38 64 37 45 C36 25 49 9 70 9 Z"
        />
        <path className="fur-tuft tuft-top" d="M62 12 C64 4 72 2 77 7 C72 9 68 13 67 18" />
        <ellipse className="lofi-face-shape" cx="70" cy="47" rx="25" ry="22" />
        <ellipse className="lofi-muzzle" cx="70" cy="58" rx="14" ry="9" />
        <g className="lofi-eyes">
          <ellipse cx="59" cy="44" rx="5.5" ry="7" />
          <ellipse cx="81" cy="44" rx="5.5" ry="7" />
          <circle cx="61" cy="41" r="1.8" />
          <circle cx="83" cy="41" r="1.8" />
        </g>
        <path className="lofi-brow" d="M52 34 C56 31 62 31 66 34 M74 34 C78 31 84 31 88 34" />
        <ellipse className="lofi-nose" cx="70" cy="55" rx="4" ry="3" />
        <path className="lofi-mouth" d="M63 63 C67 67 73 67 77 63" />
        <circle className="lofi-cheek" cx="50" cy="56" r="4" />
        <circle className="lofi-cheek" cx="90" cy="56" r="4" />
      </g>
      <g className="lofi-scarf">
        <path className="scarf-tail" d="M91 72 C106 68 118 74 128 66 C124 78 112 84 96 82 C90 79 88 75 91 72 Z" />
        <path className="scarf-band" d="M45 70 C58 79 82 79 95 70 L92 82 C80 89 60 89 48 82 Z" />
        <path className="scarf-stripe" d="M52 76 C64 82 78 82 89 76" />
      </g>
    </svg>
  );
}
