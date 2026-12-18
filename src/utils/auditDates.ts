import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

const runAudit = async () => {
  try {
    const salesSnap = await getDocs(collection(db, 'sales'));
    let timestampNativo = 0;
    let isoString = 0;
    let serialized = 0;
    let corrupt = 0;
    
    salesSnap.docs.forEach(doc => {
      const data = doc.data();
      const ts = data.timestamp;
      if (!ts) {
        corrupt++;
      } else if (ts.toDate) {
        timestampNativo++;
      } else if (typeof ts === 'string') {
        isoString++;
      } else if (ts.seconds !== undefined) {
        serialized++;
      } else {
        corrupt++;
      }
    });

    console.log(JSON.stringify({
      timestampNativo,
      isoString,
      serialized,
      corrupt,
      total: salesSnap.size
    }));
  } catch (e) {
    console.error(e);
  }
};

runAudit();
