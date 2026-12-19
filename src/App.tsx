import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Download,
  Menu,
  Search,
  X,
} from 'lucide-react';
import { BOOK_CHAPTERS, BookChapter } from './bookData';
import { extractHeadings, MarkdownRenderer } from './components/MarkdownRenderer';

interface ChapterSearchResult {
  chapter: BookChapter;
  snippet: string | null;
}

function getReadingMinutes(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

function buildSearchSnippet(content: string, query: string): string | null {
  const lowerContent = content.toLowerCase();
  const idx = lowerContent.indexOf(query.toLowerCase());
  if (idx === -1) return null;

  const start = Math.max(0, idx - 42);
  const end = Math.min(content.length, idx + query.length + 78);
  const rawSlice = content
    .slice(start, end)
    .replace(/[#`*>\-|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return `${start > 0 ? '…' : ''}${rawSlice}${end < content.length ? '…' : ''}`;
}

const QUICK_NAV_ITEMS: { label: string; chapterId: string }[] = [
  { label: 'Cover & TOC', chapterId: 'preface' },
  { label: 'Architecture', chapterId: 'ch-03' },
  { label: 'Services & APIs', chapterId: 'ch-09' },
  { label: 'Gotcha Registry', chapterId: 'ch-12' },
];

export default function App() {
  const [activeChapterId, setActiveChapterId] = useState<string>(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const matched = BOOK_CHAPTERS.find((c) => c.id === hash);
    return matched ? matched.id : BOOK_CHAPTERS[0].id;
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const activeIndex = useMemo(() => {
    const idx = BOOK_CHAPTERS.findIndex((c) => c.id === activeChapterId);
    return idx >= 0 ? idx : 0;
  }, [activeChapterId]);

  const activeChapter = BOOK_CHAPTERS[activeIndex];
  const prevChapter = activeIndex > 0 ? BOOK_CHAPTERS[activeIndex - 1] : null;
  const nextChapter =
    activeIndex < BOOK_CHAPTERS.length - 1
      ? BOOK_CHAPTERS[activeIndex + 1]
      : null;

  const headings = useMemo(
    () => extractHeadings(activeChapter.content),
    [activeChapter.content]
  );

  const readMinutes = useMemo(
    () => getReadingMinutes(activeChapter.content),
    [activeChapter.content]
  );

  const searchResults = useMemo<ChapterSearchResult[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return BOOK_CHAPTERS.map((chapter) => ({ chapter, snippet: null }));
    }

    return BOOK_CHAPTERS.reduce<ChapterSearchResult[]>((acc, chapter) => {
      const metaMatch =
        chapter.title.toLowerCase().includes(q) ||
        chapter.subtitle.toLowerCase().includes(q) ||
        chapter.filePath.toLowerCase().includes(q) ||
        chapter.number.includes(q);
      const snippet = buildSearchSnippet(chapter.content, q);
      if (metaMatch || snippet) {
        acc.push({ chapter, snippet });
      }
      return acc;
    }, []);
  }, [searchQuery]);

  const groupedChapters = useMemo(() => {
    const groups: { part: string; items: ChapterSearchResult[] }[] = [];
    for (const result of searchResults) {
      const existing = groups.find((g) => g.part === result.chapter.part);
      if (existing) {
        existing.items.push(result);
      } else {
        groups.push({ part: result.chapter.part, items: [result] });
      }
    }
    return groups;
  }, [searchResults]);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '');
      const matched = BOOK_CHAPTERS.find((c) => c.id === hash);
      if (matched) {
        setActiveChapterId(matched.id);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const updateScroll = () => {
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(0);
        return;
      }
      const pct = Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100));
      setScrollProgress(pct);
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    return () => window.removeEventListener('scroll', updateScroll);
  }, [activeChapterId]);

  const selectChapter = (chapterId: string, anchorId?: string) => {
    setActiveChapterId(chapterId);
    setMobileMenuOpen(false);
    if (window.location.hash !== `#${chapterId}`) {
      window.history.replaceState(null, '', `#${chapterId}`);
    }

    requestAnimationFrame(() => {
      if (anchorId) {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  const handleNavigateFile = (href: string) => {
    const [rawPath, rawAnchor] = href.split('#');
    const normalizedPath = rawPath.replace(/^\.\//, '');
    const target = BOOK_CHAPTERS.find((c) => c.filePath === normalizedPath);
    if (target) {
      selectChapter(target.id, rawAnchor);
    }
  };

  const handleDownloadChapter = () => {
    const blob = new Blob([activeChapter.content], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeChapter.filePath.split('/').pop() || 'chapter.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-[#E7E2D8]">
        <label htmlFor="book-search" className="sr-only">
          Search book chapters
        </label>
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#57534E] absolute left-3 pointer-events-none" />
          <input
            id="book-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search classes, configs, SQL..."
            className="w-full pl-9 pr-8 py-2 text-sm bg-[#FBF9F5] border border-[#E7E2D8] rounded-md text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:border-[#1E3A8A]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {searchQuery.trim() && (
          <p className="mt-2 text-xs text-[#57534E] tabular-nums">
            {searchResults.length}{' '}
            {searchResults.length === 1 ? 'chapter' : 'chapters'} matched
          </p>
        )}
      </div>

      <nav
        aria-label="Book Table of Contents"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-6"
      >
        {groupedChapters.length === 0 ? (
          <div className="px-3 py-6 text-sm text-[#57534E]">
            No chapters match "{searchQuery}".
          </div>
        ) : (
          groupedChapters.map((group) => (
            <div key={group.part}>
              <div className="px-2.5 mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                {group.part}
              </div>
              <ul className="space-y-1">
                {group.items.map(({ chapter, snippet }) => {
                  const isActive = chapter.id === activeChapter.id;
                  return (
                    <li key={chapter.id}>
                      <button
                        type="button"
                        onClick={() => selectChapter(chapter.id)}
                        className={`w-full text-left px-2.5 py-2 rounded-md transition-colors cursor-pointer flex items-start gap-2.5 ${
                          isActive
                            ? 'bg-[#EFEAE0] text-[#1E3A8A]'
                            : 'text-[#292524] hover:bg-[#EFEAE0]/60'
                        }`}
                      >
                        <span
                          className={`font-code text-xs pt-0.5 tabular-nums shrink-0 ${
                            isActive
                              ? 'text-[#1E3A8A] font-semibold'
                              : 'text-[#78716C]'
                          }`}
                        >
                          {chapter.number}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block text-[13.5px] leading-snug ${
                              isActive ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {chapter.title}
                          </span>
                          <span className="block text-[11.5px] text-[#57534E] mt-0.5 line-clamp-1">
                            {chapter.subtitle}
                          </span>
                          {snippet && (
                            <span className="block text-[11.5px] text-[#44403C] mt-1.5 pt-1.5 border-t border-[#E7E2D8] font-editorial leading-snug">
                              {snippet}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917] flex flex-col">
      {/* Top Bar: 3-zone single row */}
      <header className="sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur-sm border-b border-[#E7E2D8]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-md text-[#44403C] hover:text-[#1C1917] hover:bg-[#F4F0E8] cursor-pointer"
              aria-label="Open chapters menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => selectChapter('preface')}
              className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-5 h-5 text-[#1E3A8A] shrink-0" />
              <span className="font-display text-lg font-semibold tracking-tight text-[#1C1917]">
                Chaloo Engineering Reference
              </span>
            </button>
          </div>

          <nav
            aria-label="Quick section navigation"
            className="hidden md:flex items-center gap-6"
          >
            {QUICK_NAV_ITEMS.map((item) => {
              const isActive = activeChapter.id === item.chapterId;
              return (
                <button
                  key={item.chapterId}
                  type="button"
                  onClick={() => selectChapter(item.chapterId)}
                  className={`text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#1E3A8A]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadChapter}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#1E3A8A] text-[#FBF9F5] text-sm font-medium hover:bg-[#1E3A8A]/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download .md</span>
          </button>
        </div>

        {/* Reading progress hairline */}
        <div className="h-[2px] w-full bg-[#E7E2D8]/60">
          <div
            className="h-full bg-[#1E3A8A] transition-[width] duration-150"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1C1917]/35"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-80 max-w-[85vw] bg-[#F4F0E8] border-r border-[#E7E2D8] flex flex-col h-full">
            <div className="px-4 h-16 flex items-center justify-between border-b border-[#E7E2D8]">
              <span className="font-display font-semibold text-[#1C1917]">
                Chapters (13)
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-md text-[#44403C] hover:text-[#1C1917] hover:bg-[#E7E2D8]/60 cursor-pointer"
                aria-label="Close chapters menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main 3-Column Book Workspace */}
      <div className="flex-1 w-full max-w-[1440px] mx-auto flex">
        {/* Left Chapter Navigation Sidebar */}
        <aside className="hidden lg:block w-72 xl:w-80 shrink-0 bg-[#F4F0E8]/70 border-r border-[#E7E2D8]">
          <div className="sticky top-[66px] h-[calc(100vh-66px)]">
            {renderSidebarContent()}
          </div>
        </aside>

        {/* Center Reading Column */}
        <main className="flex-1 min-w-0 px-5 sm:px-10 lg:px-12 py-10">
          <div className="max-w-[74ch] mx-auto">
            {/* Quiet unboxed archival metadata */}
            <div className="mb-6 pb-4 border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
              <span className="tabular-nums">
                Chapter {activeChapter.number} · {activeChapter.part} ·{' '}
                <code className="font-code text-[#1C1917]">
                  {activeChapter.filePath}
                </code>
              </span>
              <span className="tabular-nums">~{readMinutes} min read</span>
            </div>

            <MarkdownRenderer
              markdown={activeChapter.content}
              onNavigateFile={handleNavigateFile}
            />

            {/* Chapter Previous / Next Footer */}
            <footer className="mt-16 pt-8 border-t border-[#E7E2D8] grid grid-cols-1 sm:grid-cols-2 gap-4">
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => selectChapter(prevChapter.id)}
                  className="group text-left p-4 rounded-lg border border-[#E7E2D8] bg-[#F4F0E8]/50 hover:bg-[#F4F0E8] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-xs text-[#57534E] mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous · Ch. {prevChapter.number}</span>
                  </span>
                  <span className="block font-display font-semibold text-[#1C1917] group-hover:text-[#1E3A8A] transition-colors">
                    {prevChapter.title}
                  </span>
                </button>
              ) : (
                <div />
              )}

              {nextChapter && (
                <button
                  type="button"
                  onClick={() => selectChapter(nextChapter.id)}
                  className="group text-right p-4 rounded-lg border border-[#E7E2D8] bg-[#F4F0E8]/50 hover:bg-[#F4F0E8] transition-colors cursor-pointer sm:col-start-2"
                >
                  <span className="flex items-center justify-end gap-1.5 text-xs text-[#57534E] mb-1">
                    <span>Next · Ch. {nextChapter.number}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                  <span className="block font-display font-semibold text-[#1C1917] group-hover:text-[#1E3A8A] transition-colors">
                    {nextChapter.title}
                  </span>
                </button>
              )}
            </footer>
          </div>
        </main>

        {/* Right Section Outline */}
        <aside className="hidden xl:block w-64 shrink-0 border-l border-[#E7E2D8] px-5 py-10">
          <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E] mb-3">
              On This Page
            </div>
            {headings.length === 0 ? (
              <p className="text-xs text-[#78716C]">No subsections</p>
            ) : (
              <ul className="space-y-1.5 text-[12.5px]">
                {headings.map((h) => (
                  <li
                    key={h.id}
                    className={h.level === 3 ? 'pl-3' : undefined}
                  >
                    <button
                      type="button"
                      onClick={() => scrollToHeading(h.id)}
                      className="text-left text-[#57534E] hover:text-[#1E3A8A] leading-snug transition-colors cursor-pointer"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
