import { collection, query, orderBy, getDocs, count, getCountFromServer } from 'firebase/firestore';
import { db } from '../firebase';

const runDeepDiagnosis = async () => {
  const salesRef = collection(db, 'sales');

  // 1. Estadísticas totales en Firestore
  const totalSnap = await getCountFromServer(salesRef);
  const totalCount = totalSnap.data().count;

  // 2. Fechas extremas en Firestore
  const allSalesQuery = query(salesRef, orderBy('timestamp', 'asc'));
  const allSalesSnap = await getDocs(allSalesQuery);
  const allSales = allSalesSnap.docs.map(d => d.data().timestamp?.toDate());
  
  const oldestDate = allSales[0];
  const newestDate = allSales[allSales.length - 1];

  // 3. Resultado de la consulta "Todo" (sin limit, orderBy desc)
  const todoQuery = query(salesRef, orderBy('timestamp', 'desc'));
  const todoSnap = await getDocs(todoQuery);
  const retrievedSales = todoSnap.docs.map(d => d.data().timestamp?.toDate());
  
  const retrievedOldest = retrievedSales[retrievedSales.length - 1];
  const retrievedNewest = retrievedSales[0];

  console.log(JSON.stringify({
    totalCount,
    oldestDate: oldestDate?.toISOString(),
    newestDate: newestDate?.toISOString(),
    retrievedCount: retrievedSales.length,
    retrievedOldest: retrievedOldest?.toISOString(),
    retrievedNewest: retrievedNewest?.toISOString()
  }));
};

runDeepDiagnosis();
