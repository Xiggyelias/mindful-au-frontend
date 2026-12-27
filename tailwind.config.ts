import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Playfair Display', 'serif'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          glow: "hsl(var(--primary-glow))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          surface: "hsl(var(--destructive-surface))",
          "on-surface": "hsl(var(--destructive-on-surface))",
          outline: "hsl(var(--destructive-outline))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        /* Five-slot ramps: DEFAULT is the fill/glyph hue, foreground the text that
           sits on that fill, and surface/on-surface/outline the tinted-badge
           trio. Defined per theme in index.css, so `dark:` overrides are never
           needed on a status colour. */
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
          surface: "hsl(var(--success-surface))",
          "on-surface": "hsl(var(--success-on-surface))",
          outline: "hsl(var(--success-outline))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
          surface: "hsl(var(--warning-surface))",
          "on-surface": "hsl(var(--warning-on-surface))",
          outline: "hsl(var(--warning-outline))",
        },
        info: {
          DEFAULT: "hsl(var(--info))",
          foreground: "hsl(var(--info-foreground))",
          surface: "hsl(var(--info-surface))",
          "on-surface": "hsl(var(--info-on-surface))",
          outline: "hsl(var(--info-outline))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      /* A brand or status hue cannot be both a button fill (dark enough for white text)
         and readable text on a dark page. So `bg-*` and `border-*` keep the fill colour
         above, and `text-*` resolves to a per-theme shade that passes contrast. For text
         on a light pill inside a coloured bar, use `text-<name>-fill`. */
      textColor: {
        primary: {
          DEFAULT: "hsl(var(--primary-text))",
          fill: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          glow: "hsl(var(--primary-glow))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive-text))",
          fill: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
          surface: "hsl(var(--destructive-surface))",
          "on-surface": "hsl(var(--destructive-on-surface))",
          outline: "hsl(var(--destructive-outline))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning-text))",
          fill: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
          surface: "hsl(var(--warning-surface))",
          "on-surface": "hsl(var(--warning-on-surface))",
          outline: "hsl(var(--warning-outline))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          "0%": { transform: "scale(0.95)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "voice-bar": {
          "0%, 100%": { transform: "scaleY(0.35)" },
          "50%": { transform: "scaleY(1)" },
        },
        /** Subtle breath for waveform bars near the playhead during active playback. */
        "waveform-breath": {
          "0%, 100%": { transform: "scaleY(0.85)", opacity: "0.85" },
          "50%": { transform: "scaleY(1.15)", opacity: "1" },
        },
        /** Expanding ring on the mic button while recording. */
        "mic-ring": {
          "0%": { transform: "scale(1)", opacity: "0.55" },
          "100%": { transform: "scale(2.1)", opacity: "0" },
        },
        /** Upward nudge for the "slide up to lock" hint arrow. */
        "slide-up-hint": {
          "0%, 100%": { transform: "translateY(0)", opacity: "0.55" },
          "50%": { transform: "translateY(-5px)", opacity: "1" },
        },
        /** Leftward nudge for the "slide left to cancel" hint. */
        "slide-left-hint": {
          "0%, 100%": { transform: "translateX(0)", opacity: "0.55" },
          "50%": { transform: "translateX(-5px)", opacity: "1" },
        },
        /** Voice note bubble entrance — slides up from slightly below. */
        "voice-bubble-in": {
          "0%": { opacity: "0", transform: "translateY(14px) scale(0.97)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        /** Soft lock-badge pop. */
        "lock-pop": {
          "0%": { transform: "scale(0.4)", opacity: "0" },
          "70%": { transform: "scale(1.15)" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        /** Rising reaction emoji in the spatial meadow. */
        "float-fade": {
          "0%": { opacity: "1", transform: "translate(-50%, 0) scale(0.9)" },
          "100%": { opacity: "0", transform: "translate(-50%, -64px) scale(1.2)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.5s ease-out forwards",
        "scale-in": "scale-in 0.3s ease-out forwards",
        shimmer: "shimmer 2s infinite linear",
        "voice-bar": "voice-bar 0.95s ease-in-out infinite",
        "waveform-breath": "waveform-breath 0.55s ease-in-out infinite",
        "mic-ring": "mic-ring 1.3s ease-out infinite",
        "slide-up-hint": "slide-up-hint 1.6s ease-in-out infinite",
        "slide-left-hint": "slide-left-hint 1.6s ease-in-out infinite 0.4s",
        "voice-bubble-in": "voice-bubble-in 0.35s cubic-bezier(0.34,1.56,0.64,1) forwards",
        "lock-pop": "lock-pop 0.3s cubic-bezier(0.34,1.56,0.64,1) forwards",
        "float-fade": "float-fade 2.5s ease-out forwards",
        "spin-slow": "spin 12s linear infinite",
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-primary': 'linear-gradient(135deg, hsl(351, 70%, 38%), hsl(351, 80%, 28%))',
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
