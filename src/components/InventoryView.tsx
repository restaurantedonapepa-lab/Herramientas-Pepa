import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, getDriveImageUrl, auth } from '../firebase';
import { autoSyncOfficialPrices } from '../utils/syncPrices';
import { Product, Ingredient, RecipeItem } from '../types';
import { Plus, Edit2, Trash2, Package, UtensilsCrossed, Save, X, Search, Sparkles, MoreVertical, FileSpreadsheet, ArrowLeft, Upload, Image as ImageIcon, Loader2, Share2 } from 'lucide-react';
import { ImageUpload } from './ImageUpload';
import { MetaCatalogModal } from './MetaCatalogModal';
import Swal from 'sweetalert2';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { GoogleGenAI } from "@google/genai";

const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
};

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const InventoryView: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'ingredients' | 'products'>('ingredients');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMetaModalOpen, setIsMetaModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [isProductActive, setIsProductActive] = useState(true);
  const [uploadedImageId, setUploadedImageId] = useState<string>('');
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [showIngredientList, setShowIngredientList] = useState(false);
  const [isQuickCreatingIngredient, setIsQuickCreatingIngredient] = useState(false);
  const [inventorySearch, setInventorySearch] = useState('');
  const [recipeSearch, setRecipeSearch] = useState('');

  const filteredIngredients = ingredients.filter(i => i.name.toLowerCase().includes(inventorySearch.toLowerCase()));
  const filteredProducts = products.filter(p => p.name.toLowerCase().includes(inventorySearch.toLowerCase()) || p.category.toLowerCase().includes(inventorySearch.toLowerCase()));

  const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vT_KUYEvt5fxkTpwMd38bu7VjuNrjlSwIYQ753QFWLRS93gTlTUuiDvBwJaYSsc8NOn01_yvSGJpkDG/pub?gid=0&single=true&output=csv';

  useEffect(() => {
    let unsubIngredients: (() => void) | undefined;
    let unsubProducts: (() => void) | undefined;

    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      if (unsubIngredients) unsubIngredients();
      if (unsubProducts) unsubProducts();

      if (!user) {
        setIngredients([]);
        setProducts([]);
        return;
      }

      unsubIngredients = onSnapshot(collection(db, 'ingredients'), (snapshot) => {
        setIngredients(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Ingredient)));
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'ingredients');
      });
      unsubProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
        const prods = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Product));
        autoSyncOfficialPrices(prods);
        setProducts(prods);
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'products');
      });
    });

    return () => {
      unsubscribeAuth();
      if (unsubIngredients) unsubIngredients();
      if (unsubProducts) unsubProducts();
    };
  }, []);

  const handleImportFromSheets = async () => {
    setIsImporting(true);
    try {
      const response = await fetch(CSV_URL);
      if (!response.ok) throw new Error('No se pudo descargar la hoja de cálculo. Verifica que esté publicada como CSV.');
      
      const text = await response.text();
      
      const parseCSV = (str: string) => {
        const arr = [];
        let quote = false;
        let col = "";
        let row = [];
        for (let c = 0; c < str.length; c++) {
          const char = str[c];
          const next = str[c+1];
          if (char === '"' && quote && next === '"') { col += char; c++; continue; }
          if (char === '"') { quote = !quote; continue; }
          if (char === ',' && !quote) { row.push(col); col = ""; continue; }
          if (char === '\n' && !quote) { row.push(col); arr.push(row); col = ""; row = []; continue; }
          if (char === '\r') continue;
          col += char;
        }
        if (col || row.length) { row.push(col); arr.push(row); }
        return arr;
      };

      const rows = parseCSV(text);
      let importedCount = 0;
      let updatedCount = 0;
      
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length < 2 || !row[1]) continue;

        const name = row[1].trim();
        const price = parseFloat(row[2].replace(/[^0-9.]/g, '')) || 0;
        const category = row[3]?.trim() || 'General';
        const description = row[4]?.trim() || '';
        
        let imageId = '';
        const driveLink = row[5] || '';
        const idMatch = driveLink.match(/id=([a-zA-Z0-9_-]+)/) || driveLink.match(/\/d\/([a-zA-Z0-9_-]+)/);
        if (idMatch) imageId = idMatch[1];

        try {
          const existingProduct = products.find(p => 
            p.name.toLowerCase().trim() === name.toLowerCase().trim() && 
            p.category.toLowerCase().trim() === category.toLowerCase().trim()
          );

          if (existingProduct) {
            if (price > existingProduct.price) {
              await updateDoc(doc(db, 'products', existingProduct.id), { price });
              updatedCount++;
            }
          } else {
            await addDoc(collection(db, 'products'), {
              name,
              price: price,
              category,
              description,
              imageId,
              active: true,
              recipe: []
            });
            importedCount++;
          }
        } catch (err) {
          console.error(`Error importando fila ${i}:`, err);
        }
      }
      
      Swal.fire({
        title: 'Importación Finalizada',
        html: `
          <div class="text-left space-y-2">
            <p>✅ <b>${importedCount}</b> platos nuevos añadidos.</p>
            <p>📈 <b>${updatedCount}</b> precios actualizados.</p>
            <p>Total procesado: ${rows.length - 1} filas.</p>
          </div>
        `,
        icon: 'success'
      });
    } catch (error) {
      console.error('Error importing:', error);
      Swal.fire('Error', 'No se pudo completar la importación.', 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const handleCleanDuplicates = async () => {
    const confirm = await Swal.fire({
      title: '¿Limpiar duplicados?',
      text: "Se eliminarán los platos que tengan el mismo nombre y categoría, dejando solo uno de cada uno.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, limpiar',
      cancelButtonText: 'Cancelar'
    });

    if (!confirm.isConfirmed) return;

    const seen = new Set();
    const toDelete = [];

    // Ordenamos para que si hay duplicados, se mantenga el que tenga más información (opcional)
    // Pero aquí simplemente el primero que encontremos se queda.
    for (const prod of products) {
      const key = `${prod.name.toLowerCase().trim()}-${prod.category.toLowerCase().trim()}`;
      if (seen.has(key)) {
        toDelete.push(prod.id);
      } else {
        seen.add(key);
      }
    }

    if (toDelete.length === 0) {
      Swal.fire('Sin duplicados', 'No se encontraron platos duplicados.', 'info');
      return;
    }

    try {
      for (const id of toDelete) {
        await deleteDoc(doc(db, 'products', id));
      }
      Swal.fire('Limpieza completada', `Se eliminaron ${toDelete.length} platos duplicados.`, 'success');
    } catch (error) {
      console.error("Error cleaning duplicates:", error);
      Swal.fire('Error', 'Hubo un problema al eliminar los duplicados.', 'error');
    }
  };

  const handleUpdateOfficialPrices = async () => {
    const confirm = await Swal.fire({
      title: '¿Actualizar Precios Oficiales?',
      text: "Se actualizarán los precios de los platos en el inventario según la lista oficial proporcionada.",
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Sí, actualizar',
      cancelButtonText: 'Cancelar'
    });

    if (!confirm.isConfirmed) return;

    const officialPrices = [
      { name: "QUESO FRITO CON YUCA", category: "ENTRADAS", price: 15000 },
      { name: "CHICHARRON CON YUCA", category: "ENTRADAS", price: 25000 },
      { name: "PATACON CON HOGAO Y QUESO FRITO", category: "ENTRADAS", price: 20000 },
      { name: "DEDITOS DE QUESO", category: "ENTRADAS", price: 20000 },
      { name: "SOPA DE MINESTRONE", category: "ENTRADAS", price: 18000 },

      { name: "DESAYUNO DOÑA PEPA", category: "DESAYUNOS", price: 20000 },
      { name: "CALENTADO PAISA", category: "DESAYUNOS", price: 20000 },
      { name: "COMBO DESAYUNO", category: "DESAYUNOS", price: 17000 },
      { name: "CALDO DE COSTILLA", category: "DESAYUNOS", price: 20000 },
      { name: "CALDO DE HUEVOS", category: "DESAYUNOS", price: 17000 },
      { name: "CALDO DE PESCADO", category: "DESAYUNOS", price: 20000 },
      { name: "CARNE ASADA", category: "DESAYUNOS", price: 19000 },

      { name: "CREMA POLLO", category: "CREMAS", price: 18000 },
      { name: "CREMA CHAMPIÑON", category: "CREMAS", price: 18000 },
      { name: "CREMA CEBOLLA", category: "CREMAS", price: 18000 },
      { name: "CREMA POLLO-CHAMPIÑON", category: "CREMAS", price: 23000 },
      { name: "CREMA CAMARÓN", category: "CREMAS", price: 23000 },

      { name: "CESAR CON POLLO", category: "ENSALADAS", price: 30000 },
      { name: "ENSALADA CON POLLO", category: "ENSALADAS", price: 27000 },
      { name: "ENSALADA DOÑA PEPA", category: "ENSALADAS", price: 40000 },
      { name: "ENSALADA DE AGUACATE", category: "ENSALADAS", price: 20000 },

      { name: "BAGRE", category: "SANCOCHOS", price: 42000 },
      { name: "COLA, POLLO", category: "SANCOCHOS", price: 30000 },
      { name: "PESCADO, GALLINA, COSTILLA", category: "SANCOCHOS", price: 32000 },
      { name: "MEDIO SANCOCHO (Cola, Pollo, Pescado, Costilla)", category: "SANCOCHOS", price: 25000 },

      { name: "BANDEJA DOÑA PEPA", category: "PLATOS TIPICOS", price: 50000 },
      { name: "BANDEJA PAISA", category: "PLATOS TIPICOS", price: 35000 },
      { name: "FRIJOLADA", category: "PLATOS TIPICOS", price: 35000 },
      { name: "FRIJOLADA CON PEZUÑA", category: "PLATOS TIPICOS", price: 35000 },

      { name: "ARROZ MARINERA", category: "ARROZ VARIADOS", price: 62000 },
      { name: "ARROZ CON CAMARÓN", category: "ARROZ VARIADOS", price: 62000 },
      { name: "ARROZ DOÑA PEPA", category: "ARROZ VARIADOS", price: 60000 },
      { name: "ARROZ CON POLLO", category: "ARROZ VARIADOS", price: 33000 },

      { name: "LASAGNA", category: "PASTAS", price: 33000 },
      { name: "POLLO", category: "PASTAS", price: 33000 },
      { name: "BOLOGNESA", category: "PASTAS", price: 32000 },
      { name: "CARBONARA", category: "PASTAS", price: 32000 },
      { name: "ALFREDO", category: "PASTAS", price: 35000 },
      { name: "MARISCOS", category: "PASTAS", price: 60000 },
      { name: "CAMARONES", category: "PASTAS", price: 62000 },

      { name: "PARRILLADA DOÑA PEPA", category: "CARNES", price: 70000 },
      { name: "BABY BEEF", category: "CARNES", price: 60000 },
      { name: "1/2 BABY BEEF", category: "CARNES", price: 50000 },
      { name: "CHURRASCO", category: "CARNES", price: 55000 },
      { name: "1/2 CHURRASCO", category: "CARNES", price: 45000 },
      { name: "BISTEC RES A CABALLO", category: "CARNES", price: 55000 },
      { name: "SOBREBARRIGA AL GUSTO", category: "CARNES", price: 47000 },
      { name: "LENGUA AL GUSTO", category: "CARNES", price: 47000 },
      { name: "LOMO CERDO", category: "CARNES", price: 52000 },
      { name: "CHULETA VALLUNA", category: "CARNES", price: 58000 },
      { name: "PICADA PARA 2", category: "CARNES", price: 72000 },
      { name: "PICADA PARA 3", category: "CARNES", price: 125000 },
      { name: "PICADA PARA 5", category: "CARNES", price: 150000 },

      { name: "CABRITO EN SALSA DE LA CASA", category: "ESPECIALIDADES", price: 52000 },
      { name: "COSTILLA EN SALSA BBQ", category: "ESPECIALIDADES", price: 50000 },
      { name: "BAGRE EN SALSA DE CAMARON", category: "ESPECIALIDADES", price: 65000 },
      { name: "TRUCHA EN SALSA CAMARON", category: "ESPECIALIDADES", price: 65000 },
      { name: "SALMON AL AJILLO", category: "ESPECIALIDADES", price: 65000 },
      { name: "COCTEL DE CAMARON", category: "ESPECIALIDADES", price: 48000 },
      { name: "AJIACO", category: "ESPECIALIDADES", price: 33000 },

      { name: "POLLO FRITO O EN SALSA", category: "POLLOS", price: 32000 },
      { name: "POLLO EN CHAMPIÑONES", category: "POLLOS", price: 48000 },
      { name: "POLLO CANASTA (4PZAS)", category: "POLLOS", price: 34000 },
      { name: "POLLO A LA PLANCHA", category: "POLLOS", price: 32000 },
      { name: "POLLO PARMESANO", category: "POLLOS", price: 50000 },
      { name: "CROQUETAS DE POLLO", category: "POLLOS", price: 34000 },

      { name: "SALCHIPOLLO", category: "COMIDAS RAPIDAS", price: 27000 },
      { name: "CHORIPOLLO", category: "COMIDAS RAPIDAS", price: 29000 },
      { name: "PERRO AMERICANO", category: "COMIDAS RAPIDAS", price: 12000 },
      { name: "HAMBURGUESAS (Carne o pollo + Papas fritas)", category: "COMIDAS RAPIDAS", price: 19000 },
      { name: "HAMBURGUESA MIXTA (Carne y pollo)", category: "COMIDAS RAPIDAS", price: 27000 },
      { name: "HAMBURGUESA PEPA (Carne, pollo y chuleta)", category: "COMIDAS RAPIDAS", price: 35000 },
      { name: "HAMBURGUESA CHORIMAX (Doble carne y chorizo de la casa)", category: "COMIDAS RAPIDAS", price: 32000 },
      { name: "PATACÓN CON POLLO", category: "COMIDAS RAPIDAS", price: 27000 },
      { name: "PATACÓN CON CARNE", category: "COMIDAS RAPIDAS", price: 27000 },
      { name: "ALITAS PICANTES O BBQ", category: "COMIDAS RAPIDAS", price: 25000 },
      { name: "SÁNDWICH POLLO", category: "COMIDAS RAPIDAS", price: 22000 },
      { name: "SÁNDWICH ATÚN", category: "COMIDAS RAPIDAS", price: 25000 },
      { name: "SÁNDWICH JAMÓN Y QUESO", category: "COMIDAS RAPIDAS", price: 15000 },
      { name: "CLUB HOUSE", category: "COMIDAS RAPIDAS", price: 32000 },

      { name: "CAMARONES AL AJILLO", category: "PESCADOS Y MARISCOS", price: 65000 },
      { name: "CAMARONES REBOSADOS", category: "PESCADOS Y MARISCOS", price: 65000 },
      { name: "CAZUELA DE CAMARONES", category: "PESCADOS Y MARISCOS", price: 58000 },
      { name: "CAZUELA DE MARISCOS", category: "PESCADOS Y MARISCOS", price: 55000 },
      { name: "CAZUELA DE BAGRE", category: "PESCADOS Y MARISCOS", price: 52000 },
      { name: "ROBALO A LA MARINERA", category: "PESCADOS Y MARISCOS", price: 58000 },
      { name: "ROBALO FRITO", category: "PESCADOS Y MARISCOS", price: 42000 },
      { name: "ROBALO AL GRATÍN", category: "PESCADOS Y MARISCOS", price: 48000 },
      { name: "BAGRE AL GUSTO", category: "PESCADOS Y MARISCOS", price: 42000 },
      { name: "MOJARRA AL GUSTO", category: "PESCADOS Y MARISCOS", price: 42000 },
      { name: "TRUCHA FRITA", category: "PESCADOS Y MARISCOS", price: 42000 },
      { name: "TRUCHA A LA MARINERA", category: "PESCADOS Y MARISCOS", price: 60000 },

      { name: "JUGOS NATURALES", category: "BEBIDAS", price: 6000 },
      { name: "JUGO EN LECHE", category: "BEBIDAS", price: 7000 },
      { name: "CERVEZA NACIONAL 330", category: "BEBIDAS", price: 6000 },
      { name: "CERVEZA NACIONAL 750", category: "BEBIDAS", price: 10000 },
      { name: "CLUB COLOMBIA 330", category: "BEBIDAS", price: 7000 },
      { name: "CLUB COLOMBIA 750", category: "BEBIDAS", price: 12000 },
      { name: "GASEOSA", category: "BEBIDAS", price: 5000 },
      { name: "JARRA FRAPPÉ", category: "BEBIDAS", price: 17000 },
      { name: "MEDIA JARRA FRAPPÉ", category: "BEBIDAS", price: 10000 },
      { name: "JARRA AGUA PANELA", category: "BEBIDAS", price: 12000 },
      { name: "MEDIA JARRA AGUA PANELA", category: "BEBIDAS", price: 7000 },
      { name: "CAFE CON LECHE", category: "BEBIDAS", price: 4000 },
      { name: "CHOCOLATE CALIENTE", category: "BEBIDAS", price: 5000 },
      { name: "BATIDO DE CERELAC", category: "BEBIDAS", price: 8000 },
      { name: "BATIDO CHOCOLATADA", category: "BEBIDAS", price: 8000 }
    ];

    let updatedCount = 0;
    const batch = writeBatch(db);

    for (const item of officialPrices) {
      const found = products.find(p => p.name.toLowerCase().trim() === item.name.toLowerCase().trim());
      if (found) {
        const prodRef = doc(db, 'products', found.id);
        batch.update(prodRef, { price: item.price });
        updatedCount++;
      }
    }

    try {
      await batch.commit();
      Swal.fire({
        title: '¡Precios Actualizados!',
        text: `Se han actualizado los precios de ${updatedCount} platos exitosamente según la lista oficial.`,
        icon: 'success'
      });
    } catch (error) {
      console.error("Error updating official prices:", error);
      Swal.fire('Error', 'No se pudieron actualizar los precios en la base de datos.', 'error');
    }
  };

  const handleSaveIngredient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get('name') as string,
      stock: Number(formData.get('stock')),
      unit: formData.get('unit') as string,
      minStock: Number(formData.get('minStock')) || 0,
      price: Number(formData.get('price')) || 0
    };

    if (editingItem) {
      try {
        await updateDoc(doc(db, 'ingredients', editingItem.id), data);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `ingredients/${editingItem.id}`);
      }
    } else {
      try {
        await addDoc(collection(db, 'ingredients'), data);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'ingredients');
      }
    }
    setIsModalOpen(false);
    setEditingItem(null);
  };

  const handleDeleteIngredient = async (id: string) => {
    const confirm = await Swal.fire({
      title: '¿Eliminar insumo?',
      text: "Esta acción no se puede deshacer y podría afectar a las recetas que usan este insumo.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    });

    if (confirm.isConfirmed) {
      try {
        await deleteDoc(doc(db, 'ingredients', id));
        Swal.fire('Eliminado', 'El insumo ha sido eliminado.', 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `ingredients/${id}`);
      }
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const confirm = await Swal.fire({
      title: '¿Eliminar plato?',
      text: "Esta acción no se puede deshacer y el plato desaparecerá del catálogo y TPV.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    });

    if (confirm.isConfirmed) {
      try {
        await deleteDoc(doc(db, 'products', id));
        Swal.fire('Eliminado', 'El plato ha sido eliminado.', 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
      }
    }
  };

  const handleSaveProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const data = {
      name: formData.get('name') as string,
      price: Number(formData.get('price')),
      category: formData.get('category') as string,
      description: formData.get('description') as string,
      imageId: formData.get('imageId') as string,
      active: formData.get('active') === 'on',
      packagingPrice: Number(formData.get('packagingPrice')) || 0,
      recipe: editingItem?.recipe || []
    };

    if (editingItem) {
      try {
        await updateDoc(doc(db, 'products', editingItem.id), data);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `products/${editingItem.id}`);
      }
    } else {
      try {
        await addDoc(collection(db, 'products'), data);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, 'products');
      }
    }
    setIsModalOpen(false);
    setEditingItem(null);
  };

  const addRecipeItem = (ingredientId: string) => {
    if (!editingItem) return;
    const newRecipe = [...(editingItem.recipe || []), { ingredientId, quantity: 1 }];
    setEditingItem({ ...editingItem, recipe: newRecipe });
    setShowIngredientList(false);
  };

  const updateRecipeQty = (index: number, qty: number) => {
    const newRecipe = [...(editingItem.recipe || [])];
    if (newRecipe[index]) {
      newRecipe[index].quantity = qty;
      setEditingItem({ ...editingItem, recipe: newRecipe });
    }
  };

  const removeRecipeItem = (index: number) => {
    const newRecipe = (editingItem.recipe || []).filter((_: any, i: number) => i !== index);
    setEditingItem({ ...editingItem, recipe: newRecipe });
  };

  const generateAIDescription = async () => {
    const nameInput = document.getElementById('productNameInput') as HTMLInputElement;
    const categoryInput = document.getElementsByName('category')[0] as HTMLInputElement;
    const descriptionInput = document.getElementsByName('description')[0] as HTMLTextAreaElement;

    const name = nameInput?.value || editingItem?.name;
    const category = categoryInput?.value || editingItem?.category;

    if (!name) {
      Swal.fire('Atención', 'Por favor ingresa el nombre del plato primero.', 'warning');
      return;
    }

    setIsGeneratingDescription(true);
    try {
      const ai = getAiClient();
      if (!ai) {
        Swal.fire('Configuración Requerida', 'La API Key de Gemini no está configurada. Por favor, realiza la configuración en los ajustes del proyecto.', 'info');
        return;
      }
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Eres un experto redactor gastronómico para el restaurante 'Doña Pepa'. Crea una descripción corta (máximo 150 caracteres), provocativa y deliciosa para un plato llamado '${name}' de la categoría '${category || 'General'}'. Resalta el sabor tradicional y casero. No uses comillas.`,
      });

      const text = response.text;
      if (text && descriptionInput) {
        descriptionInput.value = text.trim();
        // Trigger change event for any listeners
        descriptionInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } catch (error) {
      console.error("Error generating description:", error);
      Swal.fire('Error', 'No se pudo generar la descripción con IA.', 'error');
    } finally {
      setIsGeneratingDescription(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div className="flex bg-white rounded-xl p-1 shadow-sm border">
          <button 
            onClick={() => setActiveTab('ingredients')}
            className={`flex items-center gap-2 px-6 py-2 rounded-lg font-bold transition ${activeTab === 'ingredients' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:bg-gray-50'}`}
          >
            <Package className="w-4 h-4" /> Insumos
          </button>
          <button 
            onClick={() => setActiveTab('products')}
            className={`flex items-center gap-2 px-6 py-2 rounded-lg font-bold transition ${activeTab === 'products' ? 'bg-red-600 text-white' : 'text-gray-500 hover:bg-gray-50'}`}
          >
            <UtensilsCrossed className="w-4 h-4" /> Platos (Recetas)
          </button>
        </div>

        <div className="flex flex-1 w-full max-w-2xl gap-2 items-center flex-wrap sm:flex-nowrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input 
              type="text" 
              placeholder={activeTab === 'ingredients' ? "Buscar insumos..." : "Buscar platos o categorías..."}
              className="w-full pl-12 pr-4 py-3 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 outline-none font-medium shadow-sm transition-all"
              value={inventorySearch}
              onChange={(e) => setInventorySearch(e.target.value)}
            />
          </div>
          
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={() => { 
                setEditingItem(null); 
                setIsProductActive(true);
                setIsModalOpen(true); 
              }}
              className={cn(
                "flex-1 sm:flex-none px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition shadow-sm text-white text-sm whitespace-nowrap",
                activeTab === 'ingredients' ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"
              )}
            >
              <Plus className="w-5 h-5" /> <span className="sm:hidden">Nuevo</span><span className="hidden sm:inline">Nuevo {activeTab === 'ingredients' ? 'Insumo' : 'Plato'}</span>
            </button>

            <div className="relative group shrink-0">
              <button className="p-3 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition shadow-sm">
                <MoreVertical className="w-5 h-5 text-gray-600" />
              </button>
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 py-2">
                <button 
                  onClick={() => navigate('/bulk-edit')}
                  className="w-full px-4 py-3 text-left hover:bg-red-50 text-red-600 font-bold flex items-center gap-3 transition"
                >
                  <FileSpreadsheet className="w-4 h-4" /> Edición Masiva
                </button>
                <button 
                  onClick={handleCleanDuplicates}
                  className="w-full px-4 py-3 text-left hover:bg-orange-50 text-orange-600 font-bold flex items-center gap-3 transition"
                >
                  <Sparkles className="w-4 h-4" /> Limpiar Duplicados
                </button>
                <button 
                  onClick={handleUpdateOfficialPrices}
                  className="w-full px-4 py-3 text-left hover:bg-green-50 text-green-600 font-bold flex items-center gap-3 transition"
                >
                  <Sparkles className="w-4 h-4" /> Actualizar Precios Oficiales
                </button>
                <button 
                  onClick={() => setIsMetaModalOpen(true)}
                  className="w-full px-4 py-3 text-left hover:bg-emerald-50 text-emerald-600 font-bold flex items-center gap-3 transition"
                >
                  <Share2 className="w-4 h-4" /> Feed Meta / WhatsApp
                </button>
                <button 
                  onClick={handleImportFromSheets}
                  disabled={isImporting}
                  className="w-full px-4 py-3 text-left hover:bg-blue-50 text-blue-600 font-bold flex items-center gap-3 transition disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" /> {isImporting ? 'Importando...' : 'Importar desde Sheets'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {activeTab === 'ingredients' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredIngredients.map(ing => (
            <div key={ing.id} className="bg-white p-5 rounded-2xl shadow-sm border hover:shadow-md transition flex flex-col justify-between">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="font-black text-gray-800 text-lg">{ing.name}</h3>
                  <div className="mt-1">
                    {ing.stock <= ing.minStock ? (
                      <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest">Stock Bajo</span>
                    ) : (
                      <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest">Stock OK</span>
                    )}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => { setEditingItem(ing); setIsModalOpen(true); }} className="text-blue-600 p-2 hover:bg-blue-50 rounded-xl transition"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => handleDeleteIngredient(ing.id)} className="text-red-600 p-2 hover:bg-red-50 rounded-xl transition"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="flex items-end justify-between">
                <div className="flex flex-col">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Disponible</span>
                  <span className="text-2xl font-black text-gray-900">{ing.stock} <span className="text-sm text-gray-400 font-bold">{ing.unit}</span></span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Precio/Costo</span>
                  <span className="text-sm font-bold text-green-600">${(ing.price || 0).toLocaleString()}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Mínimo</span>
                  <span className="text-sm font-bold text-gray-600">{ing.minStock} {ing.unit}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProducts.map(prod => (
            <div key={prod.id} className="bg-white p-4 rounded-2xl shadow-sm border hover:shadow-md transition flex gap-4">
              <div className="w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 bg-gray-100 border">
                <img 
                  src={getDriveImageUrl(prod.imageId)} 
                  alt={prod.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="font-bold text-gray-800">{prod.name}</h3>
                    <p className="text-xs text-gray-500 uppercase font-bold">{prod.category}</p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => { 
                      setEditingItem(prod); 
                      setIsProductActive(prod.active ?? true);
                      setUploadedImageId(prod.imageId || '');
                      setIsModalOpen(true); 
                    }} className="text-blue-600 p-2 hover:bg-blue-50 rounded-lg transition"><Edit2 className="w-4 h-4" /></button>
                    <button onClick={() => handleDeleteProduct(prod.id)} className="text-red-600 p-2 hover:bg-red-50 rounded-lg transition"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-400 uppercase">Receta:</p>
                  {prod.recipe?.length > 0 ? (
                    <div className="space-y-1">
                      {prod.recipe.map((item, idx) => {
                        const ing = ingredients.find(i => i.id === item.ingredientId);
                        return (
                          <div key={idx} className="flex justify-between text-xs text-gray-600 bg-gray-50 p-1.5 rounded">
                            <span>{ing?.name || 'Insumo eliminado'}</span>
                            <span className="font-bold">{item.quantity} {ing?.unit}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-orange-500 italic">Sin receta configurada</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b flex justify-between items-center sticky top-0 bg-white z-10">
              <h2 className="text-xl font-bold text-gray-800">
                {editingItem ? 'Editar' : 'Nuevo'} {activeTab === 'ingredients' ? 'Insumo' : 'Plato'}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-6 h-6" /></button>
            </div>

            <form onSubmit={activeTab === 'ingredients' ? handleSaveIngredient : handleSaveProduct} className="p-6 space-y-6">
              {activeTab === 'ingredients' ? (
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-sm font-bold text-gray-700 mb-1">Nombre</label>
                    <input name="name" defaultValue={editingItem?.name} required className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Stock Inicial</label>
                    <input name="stock" type="number" step="any" defaultValue={editingItem?.stock} required className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Unidad</label>
                    <input name="unit" defaultValue={editingItem?.unit} placeholder="kg, gr, und..." required className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Stock Mínimo</label>
                    <input name="minStock" type="number" step="any" defaultValue={editingItem?.minStock} className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Precio/Costo</label>
                    <input name="price" type="number" step="any" defaultValue={editingItem?.price || 0} className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <label className="block text-sm font-bold text-gray-700 mb-1">Nombre del Plato</label>
                      <input 
                        name="name" 
                        id="productNameInput"
                        defaultValue={editingItem?.name} 
                        required 
                        className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-red-500 outline-none" 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">Precio</label>
                      <input name="price" type="number" defaultValue={editingItem?.price} required className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-red-500 outline-none" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-700 mb-1">Categoría</label>
                      <input name="category" defaultValue={editingItem?.category} required className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-red-500 outline-none" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-sm font-bold text-gray-700 mb-1">Imagen del Plato (Google Drive)</label>
                      <ImageUpload 
                        defaultValue={editingItem?.imageId} 
                        onUploadSuccess={(id) => setUploadedImageId(id)} 
                        productName={(document.getElementById('productNameInput') as HTMLInputElement)?.value || editingItem?.name}
                      />
                      <input type="hidden" name="imageId" value={uploadedImageId || editingItem?.imageId || ''} />
                      <p className="text-[10px] text-gray-400 mt-2 font-bold uppercase">
                        ID Actual: <span className="text-gray-600">{uploadedImageId || editingItem?.imageId || 'Ninguna'}</span>
                      </p>
                    </div>
                    <div className="col-span-2">
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-sm font-bold text-gray-700">Descripción</label>
                        <button 
                          type="button"
                          onClick={generateAIDescription}
                          disabled={isGeneratingDescription}
                          className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-red-600 hover:bg-red-50 px-3 py-1 rounded-full transition disabled:opacity-50"
                        >
                          {isGeneratingDescription ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          Generar con IA
                        </button>
                      </div>
                      <textarea name="description" defaultValue={editingItem?.description} className="w-full border rounded-lg p-2 focus:ring-2 focus:ring-red-500 outline-none h-20" />
                    </div>
                    <div className="flex flex-col gap-4 col-span-2">
                      <div className="flex items-center gap-2">
                        <input 
                          type="checkbox" 
                          name="active" 
                          checked={isProductActive} 
                          onChange={(e) => setIsProductActive(e.target.checked)}
                          id="active" 
                          className="w-5 h-5 rounded border-gray-300 text-red-600 focus:ring-red-500" 
                        />
                        <label htmlFor="active" className="text-sm font-bold text-gray-700">Activo en catálogo web</label>
                      </div>
                      
                      <div className="bg-orange-50 p-4 rounded-2xl border border-orange-100 animate-in fade-in slide-in-from-top-2">
                        <label className="block text-[10px] font-black text-orange-600 uppercase tracking-widest mb-2">Recargo Domicilio / Web (Empaque)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-orange-400 font-bold">$</span>
                          <input 
                            name="packagingPrice" 
                            type="number" 
                            defaultValue={editingItem?.packagingPrice || 0} 
                            className="w-full pl-8 pr-4 py-2 bg-white border border-orange-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none text-sm font-bold text-orange-900" 
                            placeholder="0"
                          />
                        </div>
                        <p className="text-[10px] text-orange-400 mt-2 font-medium italic">* Este valor se sumará al precio base en domicilios (TPV y Web).</p>
                      </div>
                    </div>
                  </div>

                  {/* Recipe Management */}
                  <div className="border-t pt-6">
                    <h3 className="font-black text-gray-800 mb-4 flex items-center justify-between uppercase tracking-widest text-xs">
                      Receta (Insumos)
                      <button 
                        type="button" 
                        onClick={() => {
                          setShowIngredientList(true);
                          setRecipeSearch('');
                        }}
                        className="text-xs bg-red-50 text-red-600 px-4 py-1.5 rounded-full hover:bg-red-100 transition font-black uppercase tracking-widest"
                      >
                        + Añadir Insumo
                      </button>
                    </h3>

                    {/* Enhanced Ingredient Selection Modal */}
                    {showIngredientList && (
                      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
                        <div className="bg-white rounded-[32px] shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
                          <div className="p-6 border-b flex justify-between items-center bg-gray-50">
                            <div className="flex items-center gap-2">
                              {isQuickCreatingIngredient && (
                                <button 
                                  type="button" 
                                  onClick={() => setIsQuickCreatingIngredient(false)}
                                  className="p-2 hover:bg-gray-200 rounded-full transition"
                                >
                                  <ArrowLeft className="w-5 h-5 text-gray-600" />
                                </button>
                              )}
                              <h3 className="font-black text-gray-800 uppercase tracking-widest text-sm">
                                {isQuickCreatingIngredient ? 'Nuevo Insumo' : 'Seleccionar Insumo'}
                              </h3>
                            </div>
                            <button type="button" onClick={() => { setShowIngredientList(false); setIsQuickCreatingIngredient(false); }} className="p-2 hover:bg-gray-200 rounded-full transition"><X className="w-5 h-5 text-gray-400" /></button>
                          </div>
                          
                          {isQuickCreatingIngredient ? (
                            <form 
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const formData = new FormData(e.currentTarget);
                                const data = {
                                  name: formData.get('name') as string,
                                  stock: Number(formData.get('stock')),
                                  unit: formData.get('unit') as string,
                                  minStock: Number(formData.get('minStock')) || 0
                                };
                                try {
                                  const docRef = await addDoc(collection(db, 'ingredients'), data);
                                  addRecipeItem(docRef.id);
                                  setIsQuickCreatingIngredient(false);
                                  setShowIngredientList(false);
                                } catch (error) {
                                  handleFirestoreError(error, OperationType.CREATE, 'ingredients');
                                }
                              }}
                              className="p-6 space-y-4 overflow-y-auto"
                            >
                              <div>
                                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Nombre</label>
                                <input name="name" required className="w-full bg-gray-100 border-none rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-red-500 outline-none" />
                              </div>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Stock Inicial</label>
                                  <input name="stock" type="number" step="any" required className="w-full bg-gray-100 border-none rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-red-500 outline-none" />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Unidad</label>
                                  <input name="unit" required placeholder="kg, gr, und..." className="w-full bg-gray-100 border-none rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-red-500 outline-none" />
                                </div>
                              </div>
                              <div>
                                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Stock Mínimo</label>
                                <input name="minStock" type="number" step="any" className="w-full bg-gray-100 border-none rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-red-500 outline-none" />
                              </div>
                              <div>
                                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Precio/Costo</label>
                                <input name="price" type="number" step="any" className="w-full bg-gray-100 border-none rounded-xl p-3 text-sm font-bold focus:ring-2 focus:ring-red-500 outline-none" />
                              </div>
                              <button type="submit" className="w-full py-4 bg-red-600 text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-lg hover:bg-red-700 transition flex items-center justify-center gap-2">
                                <Plus className="w-5 h-5" /> Crear y Añadir
                              </button>
                            </form>
                          ) : (
                            <>
                              <div className="p-4 border-b">
                                <div className="relative">
                                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                                  <input 
                                    type="text"
                                    placeholder="Buscar insumo..."
                                    className="w-full pl-10 pr-4 py-2 bg-gray-100 border-none rounded-xl text-sm font-bold focus:ring-2 focus:ring-red-500 outline-none"
                                    value={recipeSearch}
                                    onChange={(e) => setRecipeSearch(e.target.value)}
                                    autoFocus
                                  />
                                </div>
                              </div>

                              <div className="flex-1 overflow-y-auto p-2 divide-y">
                                {ingredients
                                  .filter(ing => ing.name.toLowerCase().includes(recipeSearch.toLowerCase()))
                                  .map(ing => (
                                    <button 
                                      key={ing.id} 
                                      type="button"
                                      onClick={() => addRecipeItem(ing.id)}
                                      className="w-full text-left px-4 py-3 hover:bg-gray-50 transition flex justify-between items-center group"
                                    >
                                      <div>
                                        <p className="font-bold text-gray-800 group-hover:text-red-600 transition">{ing.name}</p>
                                        <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">Unidad: {ing.unit}</p>
                                      </div>
                                      <Plus className="w-4 h-4 text-gray-300 group-hover:text-red-600" />
                                    </button>
                                  ))}
                                {ingredients.filter(ing => ing.name.toLowerCase().includes(recipeSearch.toLowerCase())).length === 0 && (
                                  <div className="p-8 text-center">
                                    <p className="text-gray-400 text-sm font-bold italic">No se encontraron insumos</p>
                                  </div>
                                )}
                              </div>

                              <div className="p-4 bg-gray-50 border-t">
                                <button 
                                  type="button"
                                  onClick={() => setIsQuickCreatingIngredient(true)}
                                  className="w-full py-3 bg-white border-2 border-dashed border-gray-300 text-gray-500 rounded-2xl font-black text-xs uppercase tracking-widest hover:border-red-500 hover:text-red-600 transition flex items-center justify-center gap-2"
                                >
                                  <Plus className="w-4 h-4" /> Crear Nuevo Insumo
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                    
                    <div className="space-y-2">
                      {editingItem?.recipe?.map((item: any, idx: number) => {
                        const ing = ingredients.find(i => i.id === item.ingredientId);
                        return (
                          <div key={idx} className="flex items-center gap-3 bg-gray-50 p-2 rounded-lg">
                            <span className="flex-1 text-sm font-medium">{ing?.name}</span>
                            <div className="flex items-center gap-2">
                              <input 
                                type="number" 
                                step="any"
                                value={item.quantity} 
                                onChange={(e) => updateRecipeQty(idx, Number(e.target.value))}
                                className="w-20 border rounded p-1 text-sm text-center"
                              />
                              <span className="text-xs text-gray-500 w-8">{ing?.unit}</span>
                              <button type="button" onClick={() => removeRecipeItem(idx)} className="text-red-500 hover:bg-red-100 p-1 rounded"><Trash2 className="w-4 h-4" /></button>
                            </div>
                          </div>
                        );
                      })}
                      {(!editingItem?.recipe || editingItem.recipe.length === 0) && (
                        <p className="text-center py-4 text-gray-400 text-sm italic">No has añadido insumos a esta receta</p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-6 border-t sticky bottom-0 bg-white">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-3 border border-gray-200 rounded-xl font-bold text-gray-600 hover:bg-gray-50 transition">Cancelar</button>
                <button type="submit" className="flex-1 py-3 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition shadow-lg flex items-center justify-center gap-2">
                  <Save className="w-5 h-5" /> Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MetaCatalogModal
        isOpen={isMetaModalOpen}
        onClose={() => setIsMetaModalOpen(false)}
        products={products}
      />
    </div>
  );
};
