import {isPlatformBrowser} from '@angular/common';
import {HttpClient} from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {catchError, map, of} from 'rxjs';
import {BilderImageRevealDirective} from './bilder-image.directive';
import {
  BILDER_MANIFEST_FALLBACK_URL,
  BILDER_MANIFEST_URL,
  BilderManifestEntry,
} from './bilder.data';

const PAGE_SIZE = 12;

/** Nachladen, lange bevor das Seitenende sichtbar wird (in Viewport-Höhen). */
const LOAD_AHEAD_ROOT_MARGIN = '0px 0px 200% 0px';

/** Tailwind-Breakpoints `sm` und `xl`. */
const TWO_COLUMNS_QUERY = '(min-width: 640px)';
const THREE_COLUMNS_QUERY = '(min-width: 1280px)';

/** Abstand + Bildunterschrift, relativ zur Spaltenbreite (grobe Schätzung). */
const FIGURE_EXTRA_HEIGHT = 0.08;
const FALLBACK_ASPECT_HEIGHT = 0.75;

function relativeHeight(entry: BilderManifestEntry): number {
  const ratio =
    entry.width && entry.height
      ? entry.height / entry.width
      : FALLBACK_ASPECT_HEIGHT;
  return ratio + FIGURE_EXTRA_HEIGHT;
}

/**
 * Verteilt Bilder der Reihe nach auf die jeweils kürzeste Spalte. Die Position
 * eines Bildes hängt nur von den Bildern davor ab: Kommen weitere dazu, landen
 * sie unten an den Spalten und nichts bereits Sichtbares verschiebt sich.
 */
function distributeIntoColumns(
  entries: BilderManifestEntry[],
  columnCount: number,
): BilderManifestEntry[][] {
  const columns: BilderManifestEntry[][] = Array.from(
    {length: columnCount},
    () => [],
  );
  const heights = new Array<number>(columnCount).fill(0);

  for (const entry of entries) {
    let target = 0;
    for (let i = 1; i < columnCount; i++) {
      if (heights[i] < heights[target]) target = i;
    }
    columns[target].push(entry);
    heights[target] += relativeHeight(entry);
  }

  return columns;
}

function sortEntries(entries: BilderManifestEntry[]): BilderManifestEntry[] {
  return [...entries].sort((a, b) => {
    const org = (a.authorOrganization ?? '').localeCompare(
      b.authorOrganization ?? '',
      'de',
    );
    if (org !== 0) return org;
    const name = a.authorName.localeCompare(b.authorName, 'de');
    if (name !== 0) return name;
    return a.filename.localeCompare(b.filename, 'de');
  });
}

@Component({
  selector: 'app-bilder',
  standalone: true,
  imports: [BilderImageRevealDirective],
  templateUrl: './bilder.html',
})
export class BilderComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly loadMoreSentinel =
    viewChild<ElementRef<HTMLDivElement>>('loadMoreSentinel');

  private loadMoreObserver: IntersectionObserver | null = null;

  protected readonly images = signal<BilderManifestEntry[]>([]);
  protected readonly visibleCount = signal(PAGE_SIZE);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly visibleImages = computed(() =>
    this.images().slice(0, this.visibleCount()),
  );

  protected readonly hasMore = computed(
    () => this.visibleCount() < this.images().length,
  );

  protected readonly columnCount = signal(1);

  protected readonly columns = computed(() =>
    distributeIntoColumns(this.visibleImages(), this.columnCount()),
  );

  protected readonly gridTemplateColumns = computed(
    () => `repeat(${this.columnCount()}, minmax(0, 1fr))`,
  );

  private readonly loadedUrls = signal(new Set<string>());

  protected hasDimensions(image: BilderManifestEntry): boolean {
    return image.width != null && image.height != null && image.width > 0;
  }

  protected imageAspectRatio(image: BilderManifestEntry): string | undefined {
    if (!this.hasDimensions(image)) return undefined;
    return `${image.width} / ${image.height}`;
  }

  protected isImageLoaded(url: string): boolean {
    return this.loadedUrls().has(url);
  }

  protected markImageLoaded(url: string): void {
    if (this.loadedUrls().has(url)) return;
    this.loadedUrls.update((urls) => new Set(urls).add(url));
  }

  protected imageAlt(image: BilderManifestEntry): string {
    if (image.authorOrganization) {
      return `Foto von ${image.authorName} (${image.authorOrganization})`;
    }
    return `Foto von ${image.authorName}`;
  }

  protected imageCaption(image: BilderManifestEntry): string {
    if (image.authorOrganization) {
      return `Bild: ${image.authorOrganization} · ${image.authorName}`;
    }
    return `Bild: ${image.authorName}`;
  }

  constructor() {
    // Im Prerender bleibt es beim Ladezustand: Die Spaltenzahl hängt vom
    // Viewport ab und die Galerie wird ohnehin erst im Browser aufgebaut.
    if (!this.isBrowser) return;

    this.watchColumnCount();

    effect(() => {
      const sentinel = this.loadMoreSentinel()?.nativeElement;
      const more = this.hasMore();
      // Nach jedem Nachladen neu beobachten: Der Observer meldet sich dann
      // erneut, falls das Seitenende immer noch in Reichweite ist.
      this.visibleCount();

      this.loadMoreObserver?.disconnect();
      this.loadMoreObserver = null;

      if (!sentinel || !more) return;

      this.loadMoreObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.loadMoreBatch();
          }
        },
        {rootMargin: LOAD_AHEAD_ROOT_MARGIN, threshold: 0},
      );
      this.loadMoreObserver.observe(sentinel);
    });

    this.destroyRef.onDestroy(() => this.loadMoreObserver?.disconnect());

    this.http
      .get<BilderManifestEntry[]>(BILDER_MANIFEST_URL)
      .pipe(
        catchError(() =>
          this.http.get<BilderManifestEntry[]>(BILDER_MANIFEST_FALLBACK_URL),
        ),
        map(sortEntries),
        catchError(() => of(null)),
      )
      .subscribe((entries) => {
        this.loading.set(false);
        if (entries === null) {
          this.error.set(
            'Die Bilder konnten gerade nicht geladen werden. Bitte versuche es später erneut.',
          );
          return;
        }
        this.images.set(entries);
        this.visibleCount.set(Math.min(PAGE_SIZE, entries.length));
      });
  }

  private watchColumnCount(): void {
    const two = window.matchMedia(TWO_COLUMNS_QUERY);
    const three = window.matchMedia(THREE_COLUMNS_QUERY);
    const update = () =>
      this.columnCount.set(three.matches ? 3 : two.matches ? 2 : 1);

    update();
    two.addEventListener('change', update);
    three.addEventListener('change', update);
    this.destroyRef.onDestroy(() => {
      two.removeEventListener('change', update);
      three.removeEventListener('change', update);
    });
  }

  private loadMoreBatch(): void {
    if (!this.hasMore()) return;
    this.visibleCount.update((count) =>
      Math.min(count + PAGE_SIZE, this.images().length),
    );
  }
}
