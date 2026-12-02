---
name: Civic Vanguard
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#45464d'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#76777d'
  outline-variant: '#c6c6cd'
  surface-tint: '#565e74'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#131b2e'
  on-primary-container: '#7c839b'
  inverse-primary: '#bec6e0'
  secondary: '#00687a'
  on-secondary: '#ffffff'
  secondary-container: '#57dffe'
  on-secondary-container: '#006172'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#00174b'
  on-tertiary-container: '#497cff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dae2fd'
  primary-fixed-dim: '#bec6e0'
  on-primary-fixed: '#131b2e'
  on-primary-fixed-variant: '#3f465c'
  secondary-fixed: '#acedff'
  secondary-fixed-dim: '#4cd7f6'
  on-secondary-fixed: '#001f26'
  on-secondary-fixed-variant: '#004e5c'
  tertiary-fixed: '#dbe1ff'
  tertiary-fixed-dim: '#b4c5ff'
  on-tertiary-fixed: '#00174b'
  on-tertiary-fixed-variant: '#003ea8'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  display:
    fontFamily: Inter
    fontSize: 3rem
    fontWeight: '700'
    lineHeight: '1.15'
    letterSpacing: -0.03em
  headline-lg:
    fontFamily: Inter
    fontSize: 2.25rem
    fontWeight: '700'
    lineHeight: '1.2'
    letterSpacing: -0.025em
  headline-lg-mobile:
    fontFamily: Inter
    fontSize: 1.75rem
    fontWeight: '700'
    lineHeight: '1.25'
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 1.5rem
    fontWeight: '600'
    lineHeight: '1.3'
    letterSpacing: -0.02em
  headline-sm:
    fontFamily: Inter
    fontSize: 1.125rem
    fontWeight: '600'
    lineHeight: '1.35'
    letterSpacing: -0.015em
  body-lg:
    fontFamily: Inter
    fontSize: 1rem
    fontWeight: '400'
    lineHeight: '1.6'
    letterSpacing: -0.005em
  body-md:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: '400'
    lineHeight: '1.55'
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 0.75rem
    fontWeight: '400'
    lineHeight: '1.5'
    letterSpacing: 0em
  label-lg:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: 0.01em
  label-md:
    fontFamily: Inter
    fontSize: 0.75rem
    fontWeight: '600'
    lineHeight: '1.2'
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 0.6875rem
    fontWeight: '700'
    lineHeight: '1.15'
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.5rem
  gutter-sm: 1rem
  margin: 2rem
  margin-sm: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

The design system establishes a high-precision, utilitarian aesthetic engineered for institutional reliability and rapid operational response. Targeted at university facility directors, field technicians, campus administration, and student reporters, the interface balances mission-critical clarity with modern enterprise refinement.

Drawing from modern high-contrast structural design and tonal layering, the UI conveys authority, rapid triage capability, and calm under operational friction. The visual rhythm avoids decorative distractions, prioritizing high-legibility typographic hierarchies, crisp compartmentalized data cards, tactile interactive states, and an explicit, unambiguous status vocabulary.

## Colors

The system uses a high-contrast architectural palette designed for prolonged analytical focus and immediate operational clarity.

- **Foundational Surfaces:** Backgrounds prioritize crisp utilitarian light surfaces (`#F8FAFC` base canvas, `#FFFFFF` elevated container surface, with `#F1F5F9` structural wells and sidebars).
- **Structural Text & Framing:** `#090D1A` handles heavy headline contrast, `#0F172A` governs primary layout framing and structural navigation, and `#1E293B` serves as primary body text and border delineator.
- **Accents & Telemetry:** `#06B6D4` delivers electric cyan precision for active highlights, focus rings, and real-time markers. `#2563EB` acts as the primary action driver for interactive affordances and key triggers.

### Semantic Status System
All status tags must utilize a dedicated 50-tint background with a 700-tint foreground and a 200-tint border:
- `REPORTED`: Slate/Indigo (`#EEF2FF`, `#4338CA`, border `#C7D2FE`)
- `ACKNOWLEDGED`: Sky (`#F0F9FF`, `#0369A1`, border `#BAE6FD`)
- `ASSIGNED`: Amber (`#FFFBEB`, `#B45309`, border `#FDE68A`)
- `IN_PROGRESS`: Cyan/Blue (`#ECFEFF`, `#0E7490`, border `#A5F3FC`)
- `RESOLVED`: Emerald (`#ECFDF5`, `#047857`, border `#A7F3D0`)
- `REJECTED`: Rose (`#FFF1F2`, `#BE123C`, border `#FECDD3`)
- `REOPENED`: Purple (`#FAF5FF`, `#7E22CE`, border `#E9D5FF`)

### Priority Token System
- `LOW`: Slate (`#F1F5F9`, `#475569`)
- `MEDIUM`: Blue (`#EFF6FF`, `#1D4ED8`)
- `HIGH`: Amber (`#FEF3C7`, `#D97706`)
- `URGENT`: Crimson Red (`#FEF2F2`, `#B91C1C`)

## Typography

The typographic scale uses a single, robust grotesque sans-serif (`Inter`) optimized for screen legibility at high data densities. 

Headings enforce tight negative letter-spacing (`-0.025em` to `-0.015em`) with bold and semi-bold weights to anchor visual hierarchy instantly. Body content prioritizes effortless scanning with an open line height (`1.55` to `1.6`) to reduce cognitive load during technical field reports. Monospaced numeric alignment (`font-variant-numeric: tabular-nums`) must be applied globally to ticket numbers, timestamps, coordinates, and metric counters.

## Layout & Spacing

The layout is structured around an 8-point base grid driving a flexible 12-column system for wide-screen dispatch consoles, transitioning to unified single-column workflows on mobile field units.

- **Desktop (1280px+):** 12-column grid, `margin`: `2rem`, `gutter`: `1.5rem`. Fixed collapsible operational sidebar (280px), multi-pane layout for ticket intake, live map, and triage queues.
- **Tablet (768px - 1279px):** 8-column grid, `margin`: `1.5rem`, `gutter`: `1rem`. Secondary analytical panels collapse into modal sheets or drawer overlays.
- **Mobile (< 768px):** 4-column fluid stack, `margin-sm`: `1rem`, `gutter-sm`: `1rem`. Actions move to a persistent, high-elevation bottom action bar with tap targets exceeding 48px.

## Elevation & Depth

Visual hierarchy is communicated through crisp structural boundaries and soft dimensional shadows, rejecting heavy glassy skeuomorphism in favor of clear architectural separation.

- **Base Layer (0dp):** Canvas `#F8FAFC`, background wells `#F1F5F9`. No shadow.
- **Card / Surface Layer (1dp):** `#FFFFFF` surfaces paired with a razor-thin border (`1px solid #E2E8F0`) and an ambient, low-opacity drop shadow: `0 1px 3px 0 rgba(15, 23, 42, 0.05), 0 1px 2px -1px rgba(15, 23, 42, 0.05)`.
- **Floating / Interactive Layer (2dp):** Popovers, dropdown menus, and elevated cards use `0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.04)` with `#CBD5E1` borders.
- **Critical Overlay (3dp):** Modal dialogs and dispatch alerts use `0 20px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.06)`.
- **Inner Framing Focus:** Interactive components (inputs, active filter tags) employ a subtle inset rim (`box-shadow: inset 0 1px 1px 0 rgba(255, 255, 255, 0.2)`) and an electric cyan halo ring (`0 0 0 3px rgba(6, 182, 212, 0.25)`) upon active keyboard focus.

## Shapes

The interface balances soft ergonomics with structural order. Containers, data cards, and modal dialogs use `rounded-xl` (1rem / 16px) and `rounded-2xl` (1.5rem / 24px) to create framed sections that humanize complex data.

Buttons, form inputs, status chips, and internal segmented controls adhere strictly to `rounded-lg` (0.5rem / 8px) or complete pill configurations where rapid scanning is mandatory. Compact badges and chips utilize circular full-radius ends (`rounded-full`) to immediately differentiate metadata tokens from rectilinear data cards.

## Components

### Buttons
- **Primary:** Solid `#2563EB` fill, white bold text, `rounded-lg`, subtle top highlight shadow, active state translates down 1px with `#1D4ED8`.
- **Secondary / Operational:** White fill, `1px solid #E2E8F0` border, `#0F172A` text, hover reveals `#F8FAFC` background with `#06B6D4` border accent.
- **Destructive:** Solid `#DC2626` or soft red fill `#FEF2F2` with `#B91C1C` text for emergency maintenance cancellations.

### Status & Priority Chips
- Height of 24px, pill-shaped (`rounded-full`), padded `space-xs` vertically and `space-sm` horizontally.
- Statuses display an internal 6px circular indicator dot beside text styled in `label-sm` uppercase.
- Priority chips use high-contrast fills without borders for instant categorization in lists.

### Input Fields & Selects
- Height of 42px, `rounded-lg`, filled `#FFFFFF` with `1px solid #CBD5E1`.
- Placeholder text in `#94A3B8`. 
- Focus state instantly replaces border with `#06B6D4` accompanied by a `3px` outer bloom (`rgba(6, 182, 212, 0.15)`).

### Issue Cards
- Structured container with `rounded-xl`, `1px solid #E2E8F0` border, and `#FFFFFF` background.
- Top partition houses issue identifier (`#ISSUE-1082` in monospaced font) left-aligned, alongside real-time status and priority badges right-aligned.
- Mid-section provides description clamped to two lines, location breadcrumb with building/floor icon tokens, and assignee avatar stacking.
- Footer houses timestamp, SLA timer indicator, and quick-action response icons.

### Checkboxes & Radios
- Size: 18px x 18px.
- Unchecked: `#FFFFFF` with `1.5px solid #94A3B8`.
- Checked: `#2563EB` background containing crisp white micro-svg check or center dot. Focus ring mirrors `#06B6D4` input focus state.

### Map & Telemetry Pins
- Specialized infrastructure pins featuring an electric cyan border halo (`#00F0FF`) with internal status coding matching the system status color matrix.