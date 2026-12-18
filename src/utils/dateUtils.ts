export const normalizeTimestamp = (timestamp: any): Date => {
  if (!timestamp) {
    console.error('normalizeTimestamp: No timestamp provided', timestamp);
    return new Date(0);
  }

  if (timestamp instanceof Date) return timestamp;

  // Firestore Timestamp native (SDK)
  if (timestamp.toDate && typeof timestamp.toDate === 'function') {
    return timestamp.toDate();
  }

  // Serialized Firestore Timestamp {seconds, nanoseconds}
  if (typeof timestamp === 'object' && timestamp.seconds !== undefined && timestamp.nanoseconds !== undefined) {
    return new Date(timestamp.seconds * 1000 + timestamp.nanoseconds / 1000000);
  }

  // ISO String or other Date string
  const d = new Date(timestamp);
  if (!isNaN(d.getTime())) return d;

  console.error('normalizeTimestamp: Unknown format', timestamp);
  return new Date(0);
};
