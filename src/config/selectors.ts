/**
 * Centralized DOM selectors for Google Maps business profiles.
 * Prefer `page.locator()` + `getByText` / `getByRole` in scrapers for visible labels;
 * this file holds stable CSS / data-attribute hooks where possible.
 */

export const SELECTORS = {
  /** Main content pane (right panel on desktop) */
  mainPane: '[role="main"]',

  basicInfo: {
    /**
     * Place title: `h1.DUwDvf` is the stable side-panel heading (often with `.lfPIob`);
     * avoid leading with `[data-attrid="title"]` — it can match a non-visible node first.
     */
    title: 'h1.DUwDvf.lfPIob, h1.DUwDvf, h1[data-attrid="title"], [data-attrid="title"]',
    category: 'button.DkEaL[jsaction*="category"], button.DkEaL',
    /** Address row: copy button + `.Io6YTe` text (current Maps HTML). */
    address:
      'button[data-item-id="address"] .Io6YTe, button[data-item-id="address"], [data-item-id*="address"] .Io6YTe, [data-attrid="kc:/location/location:address"]',
    phone:
      'button[data-item-id^="phone:"] .Io6YTe, button[data-item-id*="phone"] .Io6YTe, a[href^="tel:"]',
    plusCode: 'button[data-item-id="oloc"] .Io6YTe, button[data-item-id="oloc"]',
    website: 'a[data-attrid*="website"]',
    /** Legacy F7nice row; new UI uses `.fontDisplayLarge` + `.YTkVxc` in chart block. */
    rating: 'div.F7nice span[aria-hidden="true"], div.F7nice span.ceNzKf, div.F7nice span',
    ratingDisplayLarge: "div.jANrlb div.fontDisplayLarge, div.PPCwl div.fontDisplayLarge, div.fontDisplayLarge",
    ratingStarsSummary: 'div.YTkVxc[role="img"][aria-label*="star" i]',
    /** Histogram rows: `aria-label="5 stars, 29 reviews"` — sum for total count. */
    reviewHistogramRow: 'tr.BHOKXe[role="img"][aria-label*="review" i]',
    /** e.g. `<span role="img" aria-label="31 reviews">` */
    reviewCountAria: 'span[role="img"][aria-label*="review" i]',
    /** Prefer explicit moreReviews handler; avoid broad `*reviewChart` (wrong `.first()` match). */
    reviewCountButton: 'button[jsaction*="reviewChart.moreReviews"]',
    description: '[data-attrid="description"], .PYvSYb',
    priceLevel: "span[aria-label]",
    hoursStatus: '[jsaction*="openhours"] .ZDu9vd, .o0Svhf, [jsaction*="openhours"], [data-attrid*="hours" i]',
    claimed: '[data-attrid*="merchant" i]',
    /** Side panel "Information for …" region (optional anchor). */
    infoRegion: 'div[role="region"][aria-label^="Information for"]',
  },

  hours: {
    expandButton: 'button[jsaction*="openhours"], [jsaction*="pane.openhours"]',
    tableRows: "table.WgFkxc tr, .t39EBf tr",
  },

  photos: {
    tab: 'button[role="tab"]',
    gridImg: 'img[src*="googleusercontent"], img[src*="ggpht"]',
  },

  reviews: {
    /**
     * Tab strip: generic tab (narrow only with `.filter({ hasText: "Reviews" })` in code — too broad alone).
     */
    tabButton: 'button[role="tab"]',
    /** `aria-label="Reviews for …"` (Maps place panel). */
    reviewsTab: 'button[role="tab"][aria-label*="Reviews" i]',
    /** Captured UI: `class="hh2c6 G7m0Af"` on Reviews tab. */
    reviewsTabByClass: 'button.hh2c6[role="tab"][aria-label*="Reviews" i], button.hh2c6.G7m0Af[aria-label*="Reviews" i]',
    /** `jsaction`…`tabs.tabClick` on tab strip. */
    reviewsTabByJsaction: 'button[role="tab"][jsaction*="tabs.tabClick"][aria-label*="Reviews" i]',
    /** Tab uses `data-tab-index` (e.g. Overview=0, Reviews=1). */
    reviewsTabWithIndex: 'button[role="tab"][data-tab-index][aria-label*="Reviews" i]',
    /** Visible “Reviews” label inside tab (child of tab button). */
    reviewsTabVisibleRow: 'button[role="tab"] .Gpq6kf.NlVald',
    /** Tab button that contains the `.Gpq6kf.NlVald` “Reviews” row (captured Maps HTML). */
    reviewsTabByHasReviewsLabel: 'button[role="tab"]:has(.Gpq6kf.NlVald)',
    /** Opens full reviews from the rating chart / “N reviews” control (Maps side panel). */
    openReviewsPanel:
      'button[jsaction*="reviewChart.moreReviews"], div.Bd93Zb[jsaction*="reviewChart.moreReviews"], div[jsaction*="reviewChart.moreReviews"], div[jsaction="pane.reviewChart.moreReviews"]',
    /** Broader chart/review strip hooks when the explicit handler class moved. */
    openReviewsPanelLoose:
      'button[jsaction*="reviewChart"], div[jsaction*="reviewChart"], [jsaction*="pane.reviewChart"]',
    /** Loads next batch in side panel (`aria-label="More reviews (28)"`, class `M77dve`). */
    moreReviewsButton:
      'button[aria-label*="More reviews" i], button.M77dve[aria-label*="More reviews" i], button[jsaction*="moreReviews"]',
    sortButton: 'button[jsaction*="sort"][aria-haspopup="true"]',
    /** Fallback if Maps drops `aria-haspopup` on the sort control. */
    sortButtonLoose: 'button[jsaction*="sort"]',
    /**
     * Review card roots (comma union). Prefer `jftiEf` + `data-review-id`; include `jsaction` rows for alternate builds.
     * @see reviewCard.html — outer `div.jftiEf` + inner `div[data-review-id][jsaction*="review.in"]`.
     */
    reviewCard:
      'div.jftiEf[data-review-id], div[data-review-id].jftiEf, div[data-review-id][jsaction*="review.in"], div[data-review-id][jsaction*="review.out"]',
    /** Author line + contrib link (`data-href` or `href`). */
    author: ".d4r55, .WNxzHc",
    authorContrib: 'button[data-href*="contrib"], a[href*="contrib"], button[jsaction*="reviewerLink"][data-href*="contrib"]',
    text: "span.wiI7pd, .MyEned",
    moreButton: "button.w8nwRe",
    /** Captured card: `span.kvMYJc` star row; generic star img fallback. */
    ratingStarsInCard: 'span.kvMYJc[role="img"], span[role="img"][aria-label*="star" i]',
    date: "span.rsqaWe",
    ownerReply: "div.CDe7pd",
  },

  services: {
    section: '[data-attrid*="services" i]',
    item: 'div[role="listitem"]',
  },

  products: {
    section: '[data-attrid*="product" i]',
    card: 'div[role="article"]',
  },

  events: {
    section: '[data-attrid*="event" i]',
    card: 'div[role="article"]',
  },

  posts: {
    card: 'div[role="article"]',
  },

  qa: {
    section: '[jsaction*="question"]',
  },

  attributes: {
    row: 'button[jsaction*="pane.attributes"]',
  },

  courses: {
    section: '[data-attrid*="course" i]',
  },

  ui: {
    seeMore: "button.w8nwRe",
    cookieAccept: 'form[action*="consent"] button',
    closeDialog: '[role="dialog"] [aria-label="Close"], [aria-modal="true"] [aria-label="Close"]',
  },
} as const;
