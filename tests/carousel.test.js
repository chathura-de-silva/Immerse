import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCarouselSlideIndex,
  findCarouselDots,
  getActiveCarouselIndex,
  getEstimatedSlideCount,
  isCarouselPost
} from '../src/utils/dom-helpers.js';
import { mergeSlides, countSlides } from '../src/utils/slide-collector.js';
import { GallerySequencer } from '../src/modules/gallery-sequencer.js';

const SLIDE_WIDTH = 468;
const cdnUrl = (name) => `https://scontent.cdninstagram.com/v/t51.82787-15/${name}_n.jpg?stp=dst-jpg_e35_tt6`;

/** Mimics an <li> of Instagram's virtualized carousel at the given slide position. */
function mockCarouselItem(index) {
  return {
    tagName: 'LI',
    parentElement: { tagName: 'UL' },
    style: { transform: `translateX(${index * SLIDE_WIDTH}px)` },
    offsetWidth: SLIDE_WIDTH
  };
}

function mockImage(name, li = null) {
  return {
    tagName: 'IMG',
    src: cdnUrl(name),
    currentSrc: cdnUrl(name),
    naturalWidth: 1080,
    naturalHeight: 1350,
    getAttribute: () => null,
    closest: (sel) => (sel === 'li' ? li : null)
  };
}

/** Mimics the native pagination dots; the active dot carries aria-current="step". */
function mockDots(count, activeIndex) {
  const parent = { children: [] };
  for (let i = 0; i < count; i++) {
    parent.children.push({
      parentElement: parent,
      getAttribute: (name) => (name === 'aria-current' && i === activeIndex ? 'step' : null)
    });
  }
  return parent.children;
}

test('getCarouselSlideIndex derives the real slide position from the carousel item offset', () => {
  assert.equal(getCarouselSlideIndex(mockImage('a', mockCarouselItem(0))), 0);
  assert.equal(getCarouselSlideIndex(mockImage('b', mockCarouselItem(3))), 3);
});

test('getCarouselSlideIndex returns -1 outside carousels or other posts', () => {
  assert.equal(getCarouselSlideIndex(mockImage('single')), -1);

  const notInList = { ...mockCarouselItem(1), parentElement: { tagName: 'DIV' } };
  assert.equal(getCarouselSlideIndex(mockImage('c', notInList)), -1);

  const otherPost = { contains: () => false };
  assert.equal(getCarouselSlideIndex(mockImage('d', mockCarouselItem(1)), otherPost), -1);
});

test('carousel dots give the slide count and the active slide', () => {
  const dots = mockDots(6, 2);
  const tile = {
    querySelector: (sel) => (sel === '[aria-current="step"]' ? dots[2] : null),
    querySelectorAll: () => [],
    innerText: ''
  };

  assert.equal(findCarouselDots(tile).length, 6);
  assert.equal(getActiveCarouselIndex(tile), 2);
  assert.equal(getEstimatedSlideCount(tile), 6);
  assert.equal(isCarouselPost(tile), true);

  const noCarousel = { querySelector: () => null };
  assert.deepEqual(findCarouselDots(noCarousel), []);
  assert.equal(getActiveCarouselIndex(noCarousel), -1);
});

test('mergeSlides keeps carousel slides at their real position, leaving holes for unmounted slides', () => {
  const slides = [];

  // Opened after swiping to the end: only slides 3 and 4 are mounted
  assert.equal(mergeSlides(slides, [mockImage('s3', mockCarouselItem(2)), mockImage('s4', mockCarouselItem(3))]), true);
  assert.equal(slides.length, 4);
  assert.equal(slides[0], undefined);
  assert.equal(slides[2].url, cdnUrl('s3'));
  assert.equal(slides[3].url, cdnUrl('s4'));
  assert.equal(countSlides(slides), 2);

  // Navigating back mounts slide 1; duplicates are ignored
  mergeSlides(slides, [mockImage('s1', mockCarouselItem(0)), mockImage('s3', mockCarouselItem(2))]);
  assert.equal(slides[0].url, cdnUrl('s1'));
  assert.equal(countSlides(slides), 3);

  assert.equal(mergeSlides(slides, [mockImage('s4', mockCarouselItem(3))]), false);
});

test('mergeSlides appends images that are not in a carousel', () => {
  const slides = [];
  mergeSlides(slides, [mockImage('single')]);
  assert.equal(slides.length, 1);
  assert.equal(slides[0].url, cdnUrl('single'));
});

test('GallerySequencer opens a feed carousel at the slide the native carousel is showing', () => {
  const dots = mockDots(4, 3);
  const mounted = [mockImage('s3', mockCarouselItem(2)), mockImage('s4', mockCarouselItem(3))];
  const article = {
    tagName: 'ARTICLE',
    matches: () => false,
    querySelector: (sel) => {
      if (sel === '[aria-current="step"]') return dots[3];
      if (sel.includes('/p/')) return { getAttribute: () => '/p/CAROUSEL/' };
      return null;
    },
    querySelectorAll: (sel) => (sel.includes('img') ? mounted : []),
    contains: () => true,
    getBoundingClientRect: () => ({ top: 0, left: 0 }),
    innerText: ''
  };
  for (const img of mounted) {
    img.closest = (sel) => (sel === 'li' ? mockCarouselItem(img === mounted[0] ? 2 : 3) : sel.includes('article') ? article : null);
  }

  globalThis.window = { scrollX: 0, scrollY: 0 };
  try {
    const sequencer = new GallerySequencer();
    const posts = sequencer.syncSequence(mounted.map(img => ({ img, container: article })));

    assert.equal(posts.length, 1);
    assert.equal(posts[0].isCarousel, true);
    assert.equal(posts[0].totalSlides, 4);
    assert.equal(posts[0].slides[2].url, cdnUrl('s3'));

    // The hover button was attached to slide 3's image, but the user swiped to slide 4
    assert.deepEqual(sequencer.findLocation(mounted[0]), { postIndex: 0, slideIndex: 3 });

    // The button's image was unmounted after swiping further: fall back to the clicked tile
    const recycledImg = mockImage('s1');
    assert.deepEqual(sequencer.findLocation(recycledImg, article), { postIndex: 0, slideIndex: 3 });
  } finally {
    delete globalThis.window;
  }
});
