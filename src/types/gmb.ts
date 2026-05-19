/**
 * Core domain types for a scraped Google Maps / GMB profile.
 */

export interface GmbProfile {
  id: string;
  url: string;
  scrapedAt: string;
  basicInfo: BasicInfo;
  hours: HoursData;
  photos: Photo[];
  reviews: Review[];
  services: Service[];
  products: Product[];
  events: GmbEvent[];
  posts: Post[];
  qa: QAItem[];
  attributes: Attribute[];
  courses: Course[];
}

export interface BasicInfo {
  name: string;
  category: string[];
  address: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  phone: string;
  website: string;
  plusCode: string;
  coordinates: { lat: number; lng: number };
  rating: number;
  totalReviews: number;
  priceLevel: string;
  description: string;
  openNow: boolean;
  claimedStatus: boolean;
}

export interface HoursData {
  regularHours: DayHours[];
  holidayHours: HolidayHour[];
  moreHoursTypes: MoreHours[];
}

export interface MoreHours {
  label: string;
  hours: DayHours[];
}

export interface DayHours {
  day: string;
  periods: { open: string; close: string }[];
  closed: boolean;
}

export interface HolidayHour {
  date: string;
  open: string | null;
  close: string | null;
  closed: boolean;
  name: string;
}

export interface Photo {
  id: string;
  url: string;
  category: string;
  localPath?: string;
  uploadedAt?: string;
}

export interface Review {
  id: string;
  authorName: string;
  authorUrl: string;
  rating: number;
  text: string;
  date: string;
  relativeDate: string;
  ownerReply?: { text: string; date: string };
  photos: string[];
}

export interface Service {
  name: string;
  description?: string;
  price?: string;
  priceType?: string;
  category?: string;
}

export interface Product {
  name: string;
  description?: string;
  price?: string;
  imageUrl?: string;
  productUrl?: string;
  category?: string;
}

export interface GmbEvent {
  title: string;
  startDate: string;
  endDate?: string;
  time?: string;
  description?: string;
  imageUrl?: string;
  ctaUrl?: string;
  ctaText?: string;
}

export interface Post {
  id: string;
  type: string;
  text: string;
  imageUrl?: string;
  publishedAt: string;
  ctaUrl?: string;
  ctaText?: string;
  offerDetails?: {
    code?: string;
    terms?: string;
    validFrom?: string;
    validUntil?: string;
  };
}

export interface QAItem {
  id: string;
  question: string;
  questionAuthor: string;
  questionDate: string;
  questionLikes: number;
  answers: QAAnswer[];
}

export interface QAAnswer {
  text: string;
  author: string;
  date: string;
  likes: number;
  isOwner: boolean;
}

export interface Attribute {
  category: string;
  name: string;
  value: boolean | string;
}

export interface Course {
  name: string;
  description?: string;
  price?: string;
  schedule?: string;
  imageUrl?: string;
}
