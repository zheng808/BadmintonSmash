# BadmintonSmash — UI Design System

| | |
|---|---|
| Status | v1 for review, applied to `client/` (Expo); `web/` to align |
| Date | 2026-12-07 |
| Audience | Chinese-speaking players in Metro Vancouver opening share links in WeChat on a phone; organisers on phone and desktop |

## 1. Principles (what "modern, stylish, easy" means here)

1. **One job per screen, thumb first.** The primary action (报名 / 退出 / 结算) lives in a sticky bar at the bottom of the screen, inside the thumb zone. Top bars carry titles and status only. Secondary host actions open in a bottom sheet, not new screens.
2. **Big, calm typography.** Large bold titles, 16 px body, generous line height tuned for Chinese. Hierarchy comes from size and weight, not from boxes and lines.
3. **Status you can read, not just see.** Every state (已报名, 候补 #3, 已满, 已取消, 待付款, 已付) is a pill with text and colour; colour is never the only signal.
4. **Content over chrome.** Flat surfaces, soft borders, a single accent colour. No glass or blur on content; platform chrome (tab bars, sheets) may use the native material on iOS 26 and Material 3 on Android.
5. **Fast feel.** Skeleton placeholders instead of spinners, optimistic updates for join/leave, 150–250 ms motion that respects reduce-motion.
6. **Works inside WeChat.** Flex layouts, no `dvh` units, no heavy `backdrop-filter`, safe-area insets, tested at Chromium 86-level features.

## 2. Tokens

### 2.1 Colour

Brand: court green with a warm neutral background. Contrast checked for AA (4.5:1 body, 3:1 large text and icons).

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F7F7F5` | `#0C0D0C` | screen background |
| `surface` | `#FFFFFF` | `#161815` | cards, sheets, bars |
| `surfaceAlt` | `#F1F2F0` | `#1F221E` | inputs, secondary chips, skeletons |
| `border` | `#E4E5E2` | `#2B2F29` | hairlines, card edges |
| `text` | `#171A17` | `#F2F3F0` | primary text |
| `textSecondary` | `#5F665F` | `#A2A99F` | metadata, captions |
| `textTertiary` | `#8B918A` | `#737A70` | placeholders, disabled |
| `primary` | `#15803D` | `#4ADE80` | buttons, links, active tab |
| `onPrimary` | `#FFFFFF` | `#052E16` | text on primary |
| `primarySoft` | `#DCFCE7` | `#14532D` | tonal buttons, "confirmed" pill |
| `accent` | `#2563EB` | `#93C5FD` | info, links in text |
| `accentSoft` | `#DBEAFE` | `#1E3A8A` | info pills |
| `warning` | `#B45309` | `#FCD34D` | waitlist |
| `warningSoft` | `#FEF3C7` | `#78350F` | waitlist pill |
| `danger` | `#B91C1C` | `#FCA5A5` | destructive, cancelled |
| `dangerSoft` | `#FEE2E2` | `#7F1D1D` | cancelled pill |
| `success` | `#15803D` | `#4ADE80` | paid |
| `overlay` | `rgba(0,0,0,0.45)` | `rgba(0,0,0,0.6)` | sheet backdrop |

Avatars: initials on one of eight muted hues chosen deterministically from the user id (`#C7E9D1 #CFE3F7 #F7E1C7 #E9D5F5 #F5D5D5 #D5EDF0 #EDE6C7 #DDE3EA`, darker text), so two "Alex" look different.

### 2.2 Typography

System fonts, no downloads: iOS SF + PingFang SC, Android Roboto + Noto Sans CJK, web `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif`. Numbers (money, counts) use `tabular-nums`.

| Style | Size / line | Weight | Use |
|---|---|---|---|
| `display` | 32 / 40 | 700 | event title on the event page |
| `title` | 24 / 32 | 700 | screen titles |
| `heading` | 20 / 28 | 600 | section titles, card titles |
| `body` | 16 / 26 | 400 | default text (line height 1.6 for Chinese) |
| `bodyStrong` | 16 / 26 | 600 | emphasised body, button labels |
| `label` | 14 / 20 | 500 | form labels, pills, tab labels |
| `caption` | 13 / 18 | 400 | metadata, helper text |

No letter-spacing on Chinese body text. Respect system font scaling up to 200% without clipping.

### 2.3 Spacing, radius, elevation

- Spacing on an 8-pt grid: `4 8 12 16 20 24 32 40`. Screen gutter 16 (phone) / 24 (≥ 600 px).
- Radius: `sm 8` (inputs, small buttons), `md 12` (cards, images), `lg 16` (sheets, large buttons), `xl 24` (hero cards), `pill 999`.
- Elevation: light mode cards use `border` plus `0 1px 2px rgba(0,0,0,0.06)`; dark mode uses surface tone only. Sheets and the sticky action bar get `0 -4px 16px rgba(0,0,0,0.08)`.
- Touch targets ≥ 44 × 44 pt, ≥ 8 pt apart. Primary buttons 52 pt tall.

### 2.4 Motion

150 ms for state changes, 250 ms for sheets and screen transitions, press feedback scale 0.98 with opacity 0.9. Everything falls back to a fade when reduce-motion is on. No decorative animation.

## 3. Components

| Component | Spec |
|---|---|
| **AppBar** | Large title (24/32) on the first screen of each tab, standard 17-pt title when pushed. Back is the platform chevron. Right side holds at most one icon action. |
| **Tab bar** | 4 destinations: 首页, 发现, 账单, 我的, each with an icon (Ionicons: `home`, `compass`, `wallet`, `person`) and a label. ≥ 900 px wide on web: a left rail with the same items. |
| **Button** | `primary` filled green 52 pt; `tonal` primarySoft on surface; `ghost` text only; `destructive` danger. Full width in bottom bars, intrinsic width elsewhere. Loading state swaps the label for a spinner, keeps width. |
| **Pill** | 28 pt tall, radius pill, label 14/500: 已报名 (primarySoft), 候补 #n (warningSoft), 已满 (surfaceAlt), 已取消 (dangerSoft), 待付款 (warningSoft), 已付 (primarySoft), 已免 (surfaceAlt), level 初级/中级/高级 (accentSoft). |
| **EventCard** | Left: a date block (weekday small, day number 24/700, month small). Right: title (heading), venue row with pin icon, time row with clock icon, bottom row: spots meter (thin progress bar + "8/12 · 候补 2") and my-status pill. Level chip inline after the title. Whole card tappable, radius `md`. |
| **Event hero** | Title `display`, level chip, three icon rows (calendar, pin with "打开地图" link, host avatar + name), spots meter, description. Roster as an avatar row (first 8 + "+N") that expands to the full list. |
| **Sticky action bar** | Bottom, safe-area aware, surface with top shadow: left = helper text ("还有 3 个名额" / "候补第 2 位" / "你已报名 · 8/12"), right = primary button (报名 / 加入候补; once joined, 复制接龙 / 分享). A joined player also sees a destructive-text 取消报名 in the bar, never hidden behind scrolling. Host sees 结算 / 编辑 instead when applicable. |
| **Bottom sheet** | Host actions (关闭报名, 复制, 取消活动, 分享接龙), roster row actions (出席, 已付, 移除). Grab handle, radius `lg`, backdrop `overlay`. |
| **Form** | Labels above fields, 48-pt inputs with radius `sm`, helper and error text in caption. Sections: 基本信息 → 时间地点 → 名额与费用 → 高级选项 (collapsed: signup window, cancel deadline, level, shuttle brand, visibility). One primary button at the bottom. |
| **Roster row** | 56 pt: avatar, name + level badge, trailing status (seq / 候补 #n / attendance / paid pill). Host taps a row for the action sheet. |
| **Skeleton** | surfaceAlt blocks with a 1.2 s shimmer for cards and the event hero. |
| **EmptyState** | Icon, one sentence, one button. |
| **Toast** | Bottom, 2.5 s, for copy / share / saved confirmations. |

## 4. Screens

| Screen | Layout |
|---|---|
| 首页 Home | Large title "你好，{name}", segmented 即将 / 我发起 / 过往, card list, FAB "＋ 发起活动" bottom-right inside the thumb zone (hidden when the sticky bar is present). |
| 发现 Explore | Search field pinned under the title, card list. |
| 活动 Event | Hero, roster, details; sticky action bar; share icon in the app bar (接龙 text + link). Signed-out: same hero, counts only, button "登录后报名". |
| 发起 / 编辑 | Single scrolling form with sections above; advanced options collapsed. |
| 名单 Roster (host) | List with attendance and payment pills; tap → sheet; "分享接龙" at top. |
| 结算 Settle | Total card pinned at top (total, payers, per person) updating live; inputs below; 完成结算 in the sticky bar. |
| 账单 Money | Two groups: 我要付 (cards with host, amount, payment handles, 我已付款 button) and 待收款 (per event progress). |
| 我的 Profile | Avatar + name header, grouped rows (昵称, 水平, 联系方式, 收款方式, 语言, 通知), sign out and delete at the bottom. |

## 5. Platform notes

- **iOS 26+**: standard tab bars and sheets adopt Liquid Glass automatically when using native components; custom views must not imitate glass over content. Optional later: Expo Router native tabs for the real material.
- **Android**: Material 3 Expressive shapes map to the same radius scale; edge-to-edge and predictive back are handled by Expo.
- **Web (Expo static export and the Vite site)**: hover and focus rings (2 px primary outline), cursor pointer on tappables, content column max 640 px with the rail at ≥ 900 px, keyboard-reachable forms.
- **WeChat browser**: tested path. Avoid `100dvh` (use flex column + `min-height: 100%` + safe-area env), avoid `position: fixed` inputs, keep `backdrop-filter` out of the content layer.

## 6. Accessibility baseline

44 pt targets, AA contrast, a label on every icon button, dynamic type to 200%, colour plus text for status, reduce-motion honoured, focus order follows reading order.

## 7. Why not a UI kit (yet)

The look above comes from tokens, hierarchy and spacing, not from a library. The client stays on React Native primitives plus Ionicons, which avoids a NativeWind/Tamagui migration of an app that already works. If the team later wants utility classes and a copy-in component set, the 2026 default is NativeWind with React Native Reusables (shadcn port) or gluestack-ui; Tamagui is the alternative when one component tree must render identically on web and native. The Vite site can adopt the same tokens as CSS variables now.

## 8. Sources consulted

- Mobile UI trends and audit checklists 2026: uxpilot, forasoft, nexuxlab, 9falcons, designstudiouiux (see conversation notes for links)
- Apple HIG Materials / Liquid Glass guidance (via learnui.design, superapp.dev, imasters)
- Material 3 Expressive (m3.material.io summaries via saglitz, floow.design, appmama)
- React Native styling landscape 2026 (motionary.dev, LogRocket, appetiteui)
- Chinese typography (az-loc, bobtung on Medium, DevUI, dev.to on bilingual line-height)
- WeChat WebView constraints (Tencent docs on WKWebView adaptation, Talos report on the XWalk engine)
- Event app patterns (Pratt critiques of Partiful and Luma, Partiful design tokens on refero)
