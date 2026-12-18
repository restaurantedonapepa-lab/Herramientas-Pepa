import { doc, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { Product } from '../types';

export const OFFICIAL_PRICES: { name: string; price: number }[] = [
  { name: "QUESO FRITO CON YUCA", price: 15000 },
  { name: "CHICHARRON CON YUCA", price: 25000 },
  { name: "PATACON CON HOGAO Y QUESO FRITO", price: 20000 },
  { name: "DEDITOS DE QUESO", price: 20000 },
  { name: "SOPA DE MINESTRONE", price: 18000 },

  { name: "DESAYUNO DOÑA PEPA", price: 20000 },
  { name: "CALENTADO PAISA", price: 20000 },
  { name: "COMBO DESAYUNO", price: 17000 },
  { name: "CALDO DE COSTILLA", price: 20000 },
  { name: "CALDO DE HUEVOS", price: 17000 },
  { name: "CALDO DE PESCADO", price: 20000 },
  { name: "CARNE ASADA", price: 19000 },

  { name: "CREMA POLLO", price: 18000 },
  { name: "CREMA CHAMPIÑON", price: 18000 },
  { name: "CREMA CEBOLLA", price: 18000 },
  { name: "CREMA POLLO-CHAMPIÑON", price: 23000 },
  { name: "CREMA CAMARÓN", price: 23000 },

  { name: "CESAR CON POLLO", price: 30000 },
  { name: "ENSALADA CON POLLO", price: 27000 },
  { name: "ENSALADA DOÑA PEPA", price: 40000 },
  { name: "ENSALADA DE AGUACATE", price: 20000 },

  { name: "BAGRE", price: 42000 },
  { name: "COLA, POLLO", price: 30000 },
  { name: "PESCADO, GALLINA, COSTILLA", price: 32000 },
  { name: "MEDIO SANCOCHO (Cola, Pollo, Pescado, Costilla)", price: 25000 },

  { name: "BANDEJA DOÑA PEPA", price: 50000 },
  { name: "BANDEJA PAISA", price: 35000 },
  { name: "FRIJOLADA", price: 35000 },
  { name: "FRIJOLADA CON PEZUÑA", price: 35000 },

  { name: "ARROZ MARINERA", price: 62000 },
  { name: "ARROZ CON CAMARÓN", price: 62000 },
  { name: "ARROZ DOÑA PEPA", price: 60000 },
  { name: "ARROZ CON POLLO", price: 33000 },

  { name: "LASAGNA", price: 33000 },
  { name: "POLLO", price: 33000 },
  { name: "BOLOGNESA", price: 32000 },
  { name: "CARBONARA", price: 32000 },
  { name: "ALFREDO", price: 35000 },
  { name: "MARISCOS", price: 60000 },
  { name: "CAMARONES", price: 62000 },

  { name: "PARRILLADA DOÑA PEPA", price: 70000 },
  { name: "BABY BEEF", price: 60000 },
  { name: "1/2 BABY BEEF", price: 50000 },
  { name: "CHURRASCO", price: 55000 },
  { name: "1/2 CHURRASCO", price: 45000 },
  { name: "BISTEC RES A CABALLO", price: 55000 },
  { name: "SOBREBARRIGA AL GUSTO", price: 47000 },
  { name: "LENGUA AL GUSTO", price: 47000 },
  { name: "LOMO CERDO", price: 52000 },
  { name: "CHULETA VALLUNA", price: 58000 },
  { name: "PICADA PARA 2", price: 72000 },
  { name: "PICADA PARA 3", price: 125000 },
  { name: "PICADA PARA 5", price: 150000 },

  { name: "CABRITO EN SALSA DE LA CASA", price: 52000 },
  { name: "COSTILLA EN SALSA BBQ", price: 50000 },
  { name: "BAGRE EN SALSA DE CAMARON", price: 65000 },
  { name: "TRUCHA EN SALSA CAMARON", price: 65000 },
  { name: "SALMON AL AJILLO", price: 65000 },
  { name: "COCTEL DE CAMARON", price: 48000 },
  { name: "AJIACO", price: 33000 },

  { name: "POLLO FRITO O EN SALSA", price: 32000 },
  { name: "POLLO EN CHAMPIÑONES", price: 48000 },
  { name: "POLLO CANASTA (4PZAS)", price: 34000 },
  { name: "POLLO A LA PLANCHA", price: 32000 },
  { name: "POLLO PARMESANO", price: 50000 },
  { name: "CROQUETAS DE POLLO", price: 34000 },

  { name: "SALCHIPOLLO", price: 27000 },
  { name: "CHORIPOLLO", price: 29000 },
  { name: "PERRO AMERICANO", price: 12000 },
  { name: "HAMBURGUESAS (Carne o pollo + Papas fritas)", price: 19000 },
  { name: "HAMBURGUESA MIXTA (Carne y pollo)", price: 27000 },
  { name: "HAMBURGUESA PEPA (Carne, pollo y chuleta)", price: 35000 },
  { name: "HAMBURGUESA CHORIMAX (Doble carne y chorizo de la casa)", price: 32000 },
  { name: "PATACÓN CON POLLO", price: 27000 },
  { name: "PATACÓN CON CARNE", price: 27000 },
  { name: "ALITAS PICANTES O BBQ", price: 25000 },
  { name: "SÁNDWICH POLLO", price: 22000 },
  { name: "SÁNDWICH ATÚN", price: 25000 },
  { name: "SÁNDWICH JAMÓN Y QUESO", price: 15000 },
  { name: "CLUB HOUSE", price: 32000 },

  { name: "CAMARONES AL AJILLO", price: 65000 },
  { name: "CAMARONES REBOSADOS", price: 65000 },
  { name: "CAZUELA DE CAMARONES", price: 58000 },
  { name: "CAZUELA DE MARISCOS", price: 55000 },
  { name: "CAZUELA DE BAGRE", price: 52000 },
  { name: "ROBALO A LA MARINERA", price: 58000 },
  { name: "ROBALO FRITO", price: 42000 },
  { name: "ROBALO AL GRATÍN", price: 48000 },
  { name: "BAGRE AL GUSTO", price: 42000 },
  { name: "MOJARRA AL GUSTO", price: 42000 },
  { name: "TRUCHA FRITA", price: 42000 },
  { name: "TRUCHA A LA MARINERA", price: 60000 },

  { name: "JUGOS NATURALES", price: 6000 },
  { name: "JUGO EN LECHE", price: 7000 },
  { name: "CERVEZA NACIONAL 330", price: 6000 },
  { name: "CERVEZA NACIONAL 750", price: 10000 },
  { name: "CLUB COLOMBIA 330", price: 7000 },
  { name: "CLUB COLOMBIA 750", price: 12000 },
  { name: "GASEOSA", price: 5000 },
  { name: "JARRA FRAPPÉ", price: 17000 },
  { name: "MEDIA JARRA FRAPPÉ", price: 10000 },
  { name: "JARRA AGUA PANELA", price: 12000 },
  { name: "MEDIA JARRA AGUA PANELA", price: 7000 },
  { name: "CAFE CON LECHE", price: 4000 },
  { name: "CHOCOLATE CALIENTE", price: 5000 },
  { name: "BATIDO DE CERELAC", price: 8000 },
  { name: "BATIDO CHOCOLATADA", price: 8000 }
];

let hasSynced = false;

export async function autoSyncOfficialPrices(products: Product[]) {
  if (hasSynced || products.length === 0) return;
  hasSynced = true;

  try {
    const batch = writeBatch(db);
    let count = 0;

    for (const prod of products) {
      const match = OFFICIAL_PRICES.find(
        p => p.name.toLowerCase().trim() === prod.name.toLowerCase().trim()
      );
      if (match && prod.price !== match.price) {
        const ref = doc(db, 'products', prod.id);
        batch.update(ref, { price: match.price });
        count++;
      }
    }

    if (count > 0) {
      await batch.commit();
      console.log(`Auto-synced official prices for ${count} products.`);
    }
  } catch (err) {
    console.error("Error auto-syncing official prices:", err);
  }
}
