// Prisma returns native BigInt for large numeric columns (Video.fileSizeBytes,
// Export.fileSizeBytes, SubscriptionPlan.storageLimitBytes), but JSON.stringify
// has no built-in BigInt support and throws on it. Converting to Number is
// safe here: these columns never realistically approach
// Number.MAX_SAFE_INTEGER (~9 petabytes) given this app's upload limits.
declare global {
  interface BigInt {
    toJSON(): number;
  }
}

BigInt.prototype.toJSON = function (this: bigint): number {
  return Number(this);
};

export {};
