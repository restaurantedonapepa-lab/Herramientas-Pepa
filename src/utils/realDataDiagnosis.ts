import { collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

// Duplicating the logic from POSView to prove the error
const getSaleDateString = (timestamp: any): string => {
  if (!timestamp) return '';
  let d: Date;
  if (timestamp?.toDate) {
    d = timestamp.toDate();
  } else if (timestamp?.type === 'firestore/timestamp/1.0') {
    d = new Date(timestamp.seconds * 1000 + (timestamp.nanoseconds || 0) / 1000000);
  } else {
    d = new Date(timestamp);
  }
  if (isNaN(d.getTime())) return '';
  try {
    return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  } catch {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
};

const runDiagnosis = async () => {
  const salesRef = collection(db, 'sales');
  const q = query(salesRef, orderBy('timestamp', 'desc'), limit(50));
  const snap = await getDocs(q);

  const reportRange = { start: '2026-10-27', end: '2026-10-27' };
  console.log(`Diagnostic Report Range: ${reportRange.start} to ${reportRange.end}`);

  snap.docs.forEach(doc => {
    const data = doc.data();
    const ts = data.timestamp;
    
    // Logic as it exists in POSView.tsx
    const dStr = getSaleDateString(ts);
    const passed = dStr ? (dStr >= reportRange.start && dStr <= reportRange.end) : true;

    // Extract native Date for logging
    const nativeDate = ts?.toDate ? ts.toDate().toISOString() : new Date(ts).toISOString();

    console.log(JSON.stringify({
      id: doc.id,
      originalTimestamp: ts,
      nativeDateISO: nativeDate,
      calculatedBogotaDate: dStr,
      reportRange: reportRange,
      passedFilter: passed
    }));
  });
};

runDiagnosis();
