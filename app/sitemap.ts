import type { MetadataRoute } from "next";
import { getAppUrl, hasLibrary, hasPortraits } from "@/src/lib/config";

const BASE_URL = getAppUrl();

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...['en', 'zh-TW', 'ja', 'th'].map(language => ({
      url: `${BASE_URL}/${language}`,
      changeFrequency: 'weekly' as const,
      priority: 1,
    })),
    {
      url: `${BASE_URL}/${hasPortraits() ? 'create' : 'create/instant'}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/pricing`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/${hasLibrary() ? 'gallery' : 'create/samples'}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
  ];
}
