import mongoose, { Schema, type Document } from "mongoose";
import type { CrawlResult, PublicDiscussionResult } from "@trao/core";

export interface CrawlCacheDoc extends Document {
  urlHash: string;
  companyUrl: string;
  crawlResult: CrawlResult;
  discussionResult: PublicDiscussionResult;
  createdAt: Date;
}

const CrawlCacheSchema = new Schema<CrawlCacheDoc>({
  urlHash: { type: String, required: true, unique: true, index: true },
  companyUrl: { type: String, required: true },
  crawlResult: { type: Schema.Types.Mixed, required: true },
  discussionResult: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 },
});

export const CrawlCacheModel =
  (mongoose.models.CrawlCache as mongoose.Model<CrawlCacheDoc> | undefined) ??
  mongoose.model<CrawlCacheDoc>("CrawlCache", CrawlCacheSchema);
