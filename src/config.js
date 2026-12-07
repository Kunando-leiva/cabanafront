// src/config.js - VERSIÓN SIN LOGS
import axios from 'axios';

export const API_URL = process.env.REACT_APP_API_URL || 'https://backendcabana.onrender.com';

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: false,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === 'ECONNABORTED') {
      return Promise.reject(new Error('La solicitud tardó demasiado. Intenta nuevamente.'));
    }
    
    if (!error.response) {
      return Promise.reject(new Error('Error de conexión. Verifica tu internet.'));
    }
    
    return Promise.reject(error);
  }
);

// 🔥 VERSIÓN SIMPLIFICADA - Confía en el backend
export const getOccupiedDates = async (cabanaId = null, tipoReserva = 'noche') => {
  try {
    const url = cabanaId 
      ? `/api/reservas/ocupadas?cabanaId=${cabanaId}&tipoReserva=${tipoReserva}`
      : `/api/reservas/ocupadas?tipoReserva=${tipoReserva}`;
    
    const response = await api.get(url, {
      timeout: 8000
    });

    if (!response.data?.success) {
      throw new Error(response.data?.error || 'El servidor no pudo verificar la disponibilidad.');
    }

    const fechas = Array.isArray(response.data.fechas)
      ? response.data.fechas
      : Array.isArray(response.data.data)
        ? response.data.data
        : null;

    if (!fechas || !fechas.every((fecha) => typeof fecha === 'string')) {
      throw new Error('La respuesta de disponibilidad no tiene un formato válido.');
    }

    return fechas;
    
  } catch (error) {
    throw new Error(error.message || 'No se pudo verificar la disponibilidad. Intenta nuevamente.');
  }
};


export const formatDateForAPI = (date) => {
  if (!date) return null;
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const calcularPrecioReserva = async (fechaInicio, fechaFin, cabanaId) => {
  try {

    const response = await api.post('/api/reservas/calcular-precio', {
      fechaInicio: formatDateForAPI(fechaInicio),
      fechaFin: formatDateForAPI(fechaFin),
      cabanaId: cabanaId || undefined
    });
    
    if (response.data && response.data.success) {
      return response.data;
    } else {
      throw new Error(response.data?.error || 'Error calculando precio');
    }
  } catch (error) {
    throw error;
  }
};

export const formatearPrecioArgentino = (precio) => {
  if (precio === null || precio === undefined || isNaN(precio)) return '$0';
  
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(precio);
};

const cabanasCache = {
  data: null,
  timestamp: 0,
  ttl: 5 * 60 * 1000
};

export const obtenerCabanas = async (forceRefresh = false) => {
  const now = Date.now();
  
  if (!forceRefresh && cabanasCache.data && (now - cabanasCache.timestamp) < cabanasCache.ttl) {
    return cabanasCache.data;
  }
  
  try {
    const response = await api.get('/api/cabanas', {
      timeout: 12000
    });
    
    let data = [];
    
    if (response.data && response.data.success) {
      data = response.data.data || [];
    } else if (Array.isArray(response.data)) {
      data = response.data;
    }
    
    cabanasCache.data = data;
    cabanasCache.timestamp = now;
    
    return data;
  } catch (error) {
    
    if (cabanasCache.data) {
      return cabanasCache.data;
    }
    
    return [];
  }
};

export default api;