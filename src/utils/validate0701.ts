import { collection, query, where, getDocs, Timestamp, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { normalizeTimestamp } from './dateUtils';

const runValidation = async () => {
  const targetDate = '2026-07-01';
  console.log(`Validating date: ${targetDate}`);

  // 1. Rango generado
  const start = new Date(`${targetDate}T00:00:00`);
  const end = new Date(`${targetDate}T23:59:59`);
  console.log(`Rango: ${start.toISOString()} - ${end.toISOString()}`);

  // 2. Consulta Firestore
  const salesRef = collection(db, 'sales');
  const q = query(salesRef, 
    where('timestamp', '>=', Timestamp.fromDate(start)),
    where('timestamp', '<=', Timestamp.fromDate(end))
  );

  try {
    const snap = await getDocs(q);
    
    // 3. Documentos devueltos por Firestore
    const docs = snap.docs;
    console.log(`Docs devueltos por Firestore: ${docs.length}`);

    // 4. Mapeo
    const mapped = docs.map(d => ({ id: d.id, ...d.data() }));
    console.log(`Documentos después del mapeo: ${mapped.length}`);

    // 5. Filtrado (Simulando POSView filterSalesByDate)
    const filtered = mapped.filter(s => {
      const d = normalizeTimestamp((s as any).timestamp);
      const dStr = d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      return dStr === targetDate;
    });
    console.log(`Documentos después del filtrado: ${filtered.length}`);

    // 6. "Renderizado" (mismo conteo que filtrado)
    console.log(`Documentos "renderizados": ${filtered.length}`);

  } catch (e) {
    console.error('Error durante la validación:', e);
  }
};

runValidation();
