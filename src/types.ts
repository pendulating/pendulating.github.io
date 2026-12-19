import type socialIcons from "@assets/socialIcons";

export type Site = {
  website: string;
  author: string;
  profile: string;
  desc: string;
  title: string;
  ogImage?: string;
  lightAndDarkMode: boolean;
  postPerIndex: number;
  postPerPage: number;
  scheduledPostMargin: number;
  dynamicOgImage?: boolean;
};

/** Socials with no icon; they only appear where Socials renders as text. */
export type TextOnlySocialName = "Arena" | "SoundCloud";

export type SocialObjects = {
  name: keyof typeof socialIcons | TextOnlySocialName;
  href: string;
  active: boolean;
  linkTitle: string;
}[];
