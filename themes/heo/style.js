import { useEffect } from 'react'
import { siteConfig } from '@/lib/config'
import CONFIG from './config'

/**
 * 此处样式只对当前主题生效
 * 此处不支持tailwindCSS的 @apply 语法
 * @returns
 */
const Style = () => {
  const bgColor = siteConfig('HEO_COLOR_BG', '#f7f9fe', CONFIG)
  const bgDarkColor = siteConfig('HEO_COLOR_BG_DARK', '#18171d', CONFIG)

  useEffect(() => {
    const rootStyle = document.documentElement.style
    const previous = ['--heo-color-bg', '--heo-color-bg-dark'].map(name => ({
      name,
      value: rootStyle.getPropertyValue(name),
      priority: rootStyle.getPropertyPriority(name)
    }))
    return () => {
      previous.forEach(({ name, value, priority }) => {
        if (value) rootStyle.setProperty(name, value, priority)
        else rootStyle.removeProperty(name)
      })
    }
  }, [])

  return (
    <style jsx global>{`
      #theme-heo {
        --heo-post-cover-aspect-ratio: 505 / 220;
        --heo-color-primary: ${siteConfig(
          'HEO_COLOR_PRIMARY',
          '#4f65f0',
          CONFIG
        )};
        --heo-color-primary-dark: ${siteConfig(
          'HEO_COLOR_PRIMARY_DARK',
          '#6378ff',
          CONFIG
        )};
        --heo-color-primary-hover: ${siteConfig(
          'HEO_COLOR_PRIMARY_HOVER',
          '#3f51e5',
          CONFIG
        )};
        --heo-color-primary-text: ${siteConfig(
          'HEO_COLOR_PRIMARY_TEXT',
          '#ffffff',
          CONFIG
        )};
        --heo-color-accent: ${siteConfig(
          'HEO_COLOR_ACCENT',
          '#ca8a04',
          CONFIG
        )};
        --heo-color-bg: ${bgColor};
        --heo-color-bg-dark: ${bgDarkColor};
        --heo-color-card: #ffffff;
        --heo-color-card-dark: #1f1f26;
        --heo-color-card-muted: ${siteConfig(
          'HEO_COLOR_CARD_MUTED',
          '#f2f4f8',
          CONFIG
        )};
        --heo-color-card-muted-dark: #26262f;
        --heo-color-border: #4f65f0;
        --heo-color-border-dark: #ca8a04;
        --heo-color-text-light: ${siteConfig(
          'HEO_COLOR_TEXT',
          '#111827',
          CONFIG
        )};
        --heo-color-text-secondary-light: ${siteConfig(
          'HEO_COLOR_TEXT_SECONDARY',
          '#52525b',
          CONFIG
        )};
        --heo-color-text-dark: #f4f4f5;
        --heo-color-text-secondary-dark: #a1a1aa;
        --heo-color-text: var(--heo-color-text-light);
        --heo-color-text-secondary: var(--heo-color-text-secondary-light);

        /* Vercel / Geist-inspired precision hairline & elevation tokens */
        --geist-border: rgba(15, 23, 42, 0.09);
        --geist-border-hover: rgba(79, 101, 240, 0.45);
        --geist-shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
        --geist-shadow-card:
          0 1px 2px rgba(15, 23, 42, 0.04),
          0 8px 20px -10px rgba(15, 23, 42, 0.08);
        --geist-shadow-card-hover:
          0 4px 12px -4px rgba(15, 23, 42, 0.08),
          0 16px 32px -12px rgba(79, 101, 240, 0.16);
        --geist-shadow-float:
          0 10px 30px -6px rgba(15, 23, 42, 0.16),
          0 4px 10px -3px rgba(15, 23, 42, 0.08);
        --geist-ease-out: cubic-bezier(0.16, 1, 0.3, 1);

        background-color: var(--heo-color-bg);
        color: var(--heo-color-text);
      }

      .dark #theme-heo {
        --heo-color-primary: var(--heo-color-primary-dark);
        --heo-color-text: var(--heo-color-text-dark);
        --heo-color-text-secondary: var(--heo-color-text-secondary-dark);
        --geist-border: rgba(255, 255, 255, 0.1);
        --geist-border-hover: rgba(234, 179, 8, 0.52);
        --geist-shadow-sm: inset 0 1px 0 rgba(255, 255, 255, 0.05);
        --geist-shadow-card:
          inset 0 1px 0 rgba(255, 255, 255, 0.05),
          0 8px 24px -10px rgba(0, 0, 0, 0.55);
        --geist-shadow-card-hover:
          inset 0 1px 0 rgba(255, 255, 255, 0.09),
          0 14px 34px -10px rgba(0, 0, 0, 0.78);
        --geist-shadow-float:
          inset 0 1px 0 rgba(255, 255, 255, 0.08),
          0 18px 44px -10px rgba(0, 0, 0, 0.85);
        background-color: var(--heo-color-bg-dark);
      }

      /* Geist surface primitives: real 1px border inside box so all 4 edges stay intact on hover */
      #theme-heo .heo-surface {
        background-color: var(--heo-color-card);
        border: 1px solid var(--geist-border);
        box-shadow: var(--geist-shadow-card);
        transition:
          border-color 180ms var(--geist-ease-out),
          box-shadow 200ms var(--geist-ease-out),
          transform 200ms var(--geist-ease-out);
      }

      .dark #theme-heo .heo-surface {
        background-color: var(--heo-color-card-dark);
      }

      @media (hover: hover) {
        #theme-heo .heo-surface-interactive:hover {
          border-color: var(--geist-border-hover);
          box-shadow: var(--geist-shadow-card-hover);
        }
      }

      /* Architectural subtle dot-grid backdrop */
      #theme-heo .heo-grid-backdrop {
        background-image: radial-gradient(
          rgba(15, 23, 42, 0.09) 1px,
          transparent 1px
        );
        background-size: 20px 20px;
      }

      .dark #theme-heo .heo-grid-backdrop {
        background-image: radial-gradient(
          rgba(255, 255, 255, 0.09) 1px,
          transparent 1px
        );
      }

      #theme-heo .heo-hero-grid {
        background-image:
          linear-gradient(to right, rgba(255, 255, 255, 0.055) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(255, 255, 255, 0.055) 1px, transparent 1px);
        background-size: 32px 32px;
        -webkit-mask-image: radial-gradient(
          ellipse 80% 70% at 50% 40%,
          #000 35%,
          transparent 100%
        );
        mask-image: radial-gradient(
          ellipse 80% 70% at 50% 40%,
          #000 35%,
          transparent 100%
        );
      }

      /* Use :where(#theme-heo) so dark:* Tailwind utilities always win specificity */
      html:not(.dark) :where(#theme-heo) .bg-white {
        background-color: var(--heo-color-card);
      }

      .dark :where(#theme-heo) .dark\:bg-\[\#18171d\] {
        background-color: var(--heo-color-bg-dark);
      }

      .dark :where(#theme-heo) .dark\:bg-\[\#1e1e1e\] {
        background-color: var(--heo-color-card-dark);
      }

      :where(#theme-heo) .bg-\[\#4f65f0\] {
        background-color: var(--heo-color-primary);
      }

      :where(#theme-heo) .bg-\[\#f1f3f8\] {
        background-color: var(--heo-color-card-muted);
      }

      :where(#theme-heo) .bg-indigo-600,
      :where(#theme-heo) .hover\:bg-indigo-600:hover {
        background-color: var(--heo-color-primary-hover);
      }

      .dark :where(#theme-heo) .dark\:bg-yellow-600,
      .dark :where(#theme-heo) .dark\:hover\:bg-yellow-600:hover {
        background-color: var(--heo-color-accent);
      }

      html:not(.dark) :where(#theme-heo) .text-black {
        color: var(--heo-color-text);
      }

      html:not(.dark) :where(#theme-heo) .text-gray-600 {
        color: var(--heo-color-text-secondary);
      }

      :where(#theme-heo) .hover\:text-indigo-600:hover,
      :where(#theme-heo) .group:hover .group-hover\:text-indigo-600 {
        color: var(--heo-color-primary-hover);
      }

      :where(#theme-heo) .hover\:border-indigo-600:hover {
        border-color: var(--heo-color-border);
      }

      .dark :where(#theme-heo) .dark\:hover\:border-yellow-600:hover {
        border-color: var(--heo-color-border-dark);
      }

      .dark #theme-heo #notion-article .notion-external-block,
      #theme-heo.dark #notion-article .notion-external-block {
        background: var(--heo-color-card-dark) !important;
        border-color: var(--geist-border) !important;
      }

      .dark #theme-heo #notion-article .notion-external-title,
      #theme-heo.dark #notion-article .notion-external-title {
        color: var(--heo-color-text-dark) !important;
      }

      .dark #theme-heo #notion-article .notion-external-subtitle,
      .dark #theme-heo #notion-article .notion-external-block-desc,
      #theme-heo.dark #notion-article .notion-external-subtitle,
      #theme-heo.dark #notion-article .notion-external-block-desc {
        color: var(--heo-color-text-secondary-dark) !important;
      }

      /* Notion article Geist refinements */
      #theme-heo #notion-article .notion-code {
        border: 1px solid var(--geist-border);
        border-radius: 0.75rem;
        box-shadow: var(--geist-shadow-sm);
      }

      #theme-heo #notion-article .notion-callout {
        border: 1px solid var(--geist-border);
        border-radius: 0.75rem;
      }

      #theme-heo #notion-article .notion-quote {
        border-left-width: 3px;
        border-left-color: var(--heo-color-primary);
      }

      .dark #theme-heo #notion-article .notion-quote {
        border-left-color: var(--heo-color-accent);
      }

      body {
        background-color: var(--heo-color-bg, ${bgColor});
      }

      html.dark body {
        background-color: var(--heo-color-bg-dark, ${bgDarkColor});
      }

      #theme-heo #announcement-content .notion {
        color: white;
      }

      ::-webkit-scrollbar-thumb {
        background: rgba(100, 116, 139, 0.35);
        border-radius: 9999px;
        cursor: pointer;
      }

      ::-webkit-scrollbar-thumb:hover {
        background: rgba(100, 116, 139, 0.55);
      }

      ::-webkit-scrollbar {
        width: 7px;
        height: 7px;
      }

      #more {
        white-space: nowrap;
      }

      #theme-heo #notion-article {
        overflow: visible;
      }

      #theme-heo #notion-article[style*='--heo-article-font-size'],
      #theme-heo #notion-article[style*='--heo-article-font-size'] .notion {
        font-size: var(--heo-article-font-size) !important;
      }

      #theme-heo .heo-font-slider {
        -webkit-appearance: none;
        appearance: none;
        background: transparent;
      }

      #theme-heo .heo-font-slider::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.35);
      }

      #theme-heo .heo-font-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 18px;
        height: 18px;
        border-radius: 9999px;
        background: #ffffff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
        margin-top: -7px;
      }

      #theme-heo .heo-font-slider::-moz-range-track {
        height: 4px;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.35);
      }

      #theme-heo .heo-font-slider::-moz-range-thumb {
        width: 18px;
        height: 18px;
        border: 0;
        border-radius: 9999px;
        background: #ffffff;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
      }

      #theme-heo .heo-post-cover {
        aspect-ratio: var(--heo-post-cover-aspect-ratio);
      }

      #theme-heo #notion-article .notion-text,
      #theme-heo #notion-article .notion-h,
      #theme-heo #notion-article .notion-list,
      #theme-heo #notion-article .notion-quote,
      #theme-heo #notion-article .notion-callout,
      #theme-heo #notion-article .notion-toggle,
      #theme-heo #notion-article .notion-table-of-contents,
      #theme-heo #notion-article .notion-bookmark,
      #theme-heo #notion-article .notion-page-link {
        width: 100%;
        max-width: 100%;
        margin-left: 0 !important;
        margin-right: 0 !important;
      }

      #theme-heo #notion-article .notion-asset-wrapper,
      #theme-heo #notion-article .notion-code,
      #theme-heo #notion-article .notion-table,
      #theme-heo #notion-article .notion-board,
      #theme-heo #notion-article .notion-gallery,
      #theme-heo #notion-article .notion-simple-table {
        max-width: 100%;
      }

      .recent-top-post-group::-webkit-scrollbar {
        display: none;
      }

      .scroll-hidden::-webkit-scrollbar {
        display: none;
      }

      * {
        box-sizing: border-box;
      }

      .tags-group-wrapper {
        animation: rowup 60s linear infinite;
      }

      #banners:hover .tags-group-wrapper {
        animation-play-state: paused;
      }

      @keyframes rowup {
        0% {
          transform: translate3d(0%, 0, 0);
        }
        100% {
          transform: translate3d(-50%, 0, 0);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .tags-group-wrapper {
          animation: none;
          transform: none;
        }
      }
    `}</style>
  )
}

export { Style }
