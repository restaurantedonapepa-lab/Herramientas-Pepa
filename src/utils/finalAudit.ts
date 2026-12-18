import { collection, query, orderBy, getDocs, getCountFromServer, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { getLocalSales } from './salesStorage';
import { normalizeTimestamp } from './dateUtils';

const auditSalesPipeline = async () => {
  const salesRef = collection(db, 'sales');

  // 1. Firestore Total (Firestore)
  const totalSnap = await getCountFromServer(salesRef);
  const totalCount = totalSnap.data().count;

  // 2. Venta más antigua existente (Firestore raw)
  const oldestSnap = await getDocs(query(salesRef, orderBy('timestamp', 'asc'), limit(1)));
  const oldestFirestore = oldestSnap.docs[0].data().timestamp?.toDate();

  // 3. fetchReportData (Consulta + Mapeo)
  const salesQuery = query(salesRef, orderBy('timestamp', 'desc'), limit(500));
  const snapReport = await getDocs(salesQuery);
  const reportSales = snapReport.docs.map(d => ({ id: d.id, ...d.data() }));

  // 4. fetchHistoryData (Consulta + Mapeo)
  const historyQuery = query(salesRef, orderBy('timestamp', 'desc'), limit(400));
  const snapHistory = await getDocs(historyQuery);
  const historySales = snapHistory.docs.map(d => ({ id: d.id, ...d.data() }));

  // 5. Caché Local (getLocalSales)
  const localSales = getLocalSales();

  // 6. Diagnóstico de desaparición (Histórico vs Firestore)
  // Hallar la venta más antigua en Firestore
  const allSnap = await getDocs(query(salesRef, orderBy('timestamp', 'asc')));
  const allSales = allSnap.docs.map(d => ({id: d.id, ts: d.data().timestamp?.toDate()}));
  
  const oldestInFirestore = allSales[0];
  const oldestInReport = (reportSales[reportSales.length - 1] as any).timestamp?.toDate();
  const oldestInHistory = (historySales[historySales.length - 1] as any).timestamp?.toDate();
  const oldestInLocal = localSales.length > 0 ? normalizeTimestamp(localSales[localSales.length-1].timestamp) : null;

  console.log(JSON.stringify({
    firestoreTotal: totalCount,
    oldestInFirestore: oldestInFirestore,
    reportRetrievedCount: reportSales.length,
    oldestInReport: oldestInReport,
    historyRetrievedCount: historySales.length,
    oldestInHistory: oldestInHistory,
    localCacheCount: localSales.length,
    oldestInLocal: oldestInLocal
  }));
};

auditSalesPipeline();
