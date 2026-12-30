/**
 * slide-collector.js
 * Builds a post's slide list from the images Instagram currently has mounted.
 */

import { getHighestResolutionUrl } from './srcset-parser.js';
import { getCarouselSlideIndex } from './dom-helpers.js';

/**
 * Merges post images into a slide list in place.
 *
 * Carousel images are stored at their real carousel position. Instagram only mounts
 * a window of slides around the active one, so the list can be sparse: a hole is a
 * slide that has not been mounted yet. Images outside a carousel are appended.
 *
 * @param {Array<Object|undefined>} slides Existing slides of the post (mutated).
 * @param {HTMLImageElement[]} images Legitimate post images currently in the DOM.
 * @param {HTMLElement} [postContainer]
 * @returns {boolean} Whether any slide was added.
 */
export function mergeSlides(slides, images, postContainer) {
  let added = false;

  for (const img of images) {
    const url = getHighestResolutionUrl(img);
    if (!url || slides.some(s => s && s.url === url)) continue;

    const slide = {
      url,
      width: img.naturalWidth || 1080,
      height: img.naturalHeight || 1080,
      element: img
    };

    const index = getCarouselSlideIndex(img, postContainer);
    if (index >= 0) {
      if (slides[index]) continue;
      slides[index] = slide;
    } else {
      slides.push(slide);
    }
    added = true;
  }

  return added;
}

/**
 * Counts the slides that have been discovered (ignores holes).
 *
 * @param {Array<Object|undefined>} slides
 * @returns {number}
 */
export function countSlides(slides) {
  return slides ? slides.filter(Boolean).length : 0;
}
