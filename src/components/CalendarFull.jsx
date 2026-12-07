// src/components/CalendarFull.jsx - VERSIÓN CON allowSelectOccupied
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import './CalendarFull.css';
import { Spinner, Alert } from 'react-bootstrap';
import { FaExclamationTriangle } from 'react-icons/fa';
import { getOccupiedDates } from '../config';

const CalendarFull = ({ 
  cabanaId, // 🔥 Puede ser: ID real, "todas", o null/undefined
  onDatesSelected, 
  precioPorNoche,
  showInline = false,
  showTotal = true,
  allowSelectOccupied = false,
  singleSelection = false,
  tipoReserva = 'noche'
}) => {
  const [dateRange, setDateRange] = useState(singleSelection ? null : [null, null]);
  const [occupiedNights, setOccupiedNights] = useState([]);
  const [availabilityReady, setAvailabilityReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const isMounted = useRef(true);
  const timeoutRef = useRef(null);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const normalizeDate = useCallback((date) => {
    if (!date) return null;
    try {
      const d = new Date(date);
      if (isNaN(d.getTime())) return null;
      d.setHours(0, 0, 0, 0);
      return d;
    } catch {
      return null;
    }
  }, []);

  const dateToYMD = useCallback((date) => {
    const d = normalizeDate(date);
    if (!d) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, [normalizeDate]);

  // 🔥 Obtiene fechas ocupadas
  useEffect(() => {
    const fetchOccupiedDates = async () => {
      try {
        setLoading(true);
        setAvailabilityReady(false);
        setError(null);
        
        const idToFetch = cabanaId && cabanaId !== "todas" ? cabanaId : null;
        
        console.log(`📡 Obteniendo fechas ocupadas ${idToFetch ? `para cabaña ${idToFetch}` : 'para TODAS las cabañas'}`);
        
        const occupiedData = await getOccupiedDates(idToFetch, tipoReserva);
        
        if (!isMounted.current) return;
        
        if (Array.isArray(occupiedData) && occupiedData.length > 0) {
          // El backend ya devuelve las noches ocupadas desde check-in
          // hasta la noche anterior al check-out. No inferimos check-ins
          // a partir de fechas consecutivas: eso liberaba por error
          // la primera noche de cada bloque de ocupación.
          const noches = [...new Set(occupiedData)].sort();
          console.log(`📊 ${noches.length} noches ocupadas:`, noches);
          setOccupiedNights(noches);
        } else {
          setOccupiedNights([]);
        }
        setAvailabilityReady(true);
        
      } catch (err) {
        if (!isMounted.current) return;
        console.error('❌ Error:', err);
        setError('No se pudo verificar la disponibilidad. El calendario queda bloqueado hasta recuperar la conexión.');
        setOccupiedNights([]);
        setAvailabilityReady(false);
      } finally {
        if (isMounted.current) {
          timeoutRef.current = setTimeout(() => {
            if (isMounted.current) setLoading(false);
          }, 100);
        }
      }
    };

    fetchOccupiedDates();
  }, [cabanaId, tipoReserva]);

  // ✅ VALIDACIÓN - Solo verifica noches ocupadas (ahora condicional)
  const isValidRange = useCallback((start, end) => {
    if (!start || !end) return false;
    
    const startDate = normalizeDate(start);
    const endDate = normalizeDate(end);
    
    if (!startDate || !endDate || !availabilityReady) return false;
    if (singleSelection) {
      if (startDate.getTime() !== endDate.getTime()) return false;
      const today = normalizeDate(new Date());
      if (startDate < today) return false;
      return allowSelectOccupied || !occupiedNights.includes(dateToYMD(startDate));
    }
    if (startDate >= endDate) return false;
    
    const today = normalizeDate(new Date());
    if (startDate < today) return false;
    
    // Si se permiten seleccionar ocupadas, saltar esta validación
    if (allowSelectOccupied) {
      return true;
    }
    
    // Verificar que NINGUNA noche en el rango esté ocupada
    const occupiedSet = new Set(occupiedNights);
    const current = new Date(startDate);
    
    while (current < endDate) {
      const dateStr = dateToYMD(current);
      if (occupiedSet.has(dateStr)) {
        console.log(`❌ Noche ocupada encontrada: ${dateStr}`);
        return false;
      }
      current.setDate(current.getDate() + 1);
    }
    
    return true;
  }, [occupiedNights, normalizeDate, dateToYMD, allowSelectOccupied, singleSelection, availabilityReady]);

  const handleDateChange = useCallback((newDateRange) => {
    if (!isMounted.current) return;
    
    // react-calendar devuelve un Date en selección única y un array [inicio, fin]
    // cuando selectRange está activo. En modo rango, el primer clic es una
    // selección parcial válida, no un rango inválido.
    const start = singleSelection
      ? newDateRange
      : Array.isArray(newDateRange) ? newDateRange[0] : null;
    const end = singleSelection
      ? newDateRange
      : Array.isArray(newDateRange) ? newDateRange[1] : null;
    
    console.log('📅 Nuevo rango:', {
      start: start ? dateToYMD(start) : null,
      end: end ? dateToYMD(end) : null,
      modo: cabanaId ? 'por cabaña' : 'global',
      allowSelectOccupied,
      singleSelection
    });
    
    setDateRange(newDateRange);
    setError(null);
    
    if (!start) return;

    if (!end) {
      // Esperar el segundo clic sin borrar la selección parcial ni avisar error.
      return;
    }
    
    if (isValidRange(start, end)) {
      console.log('✅ Rango válido');
      if (onDatesSelected) onDatesSelected(start, end);
    } else {
      console.log('❌ Rango inválido');
      setError('Las fechas seleccionadas no están disponibles');
      if (onDatesSelected) onDatesSelected(null, null);
    }
  }, [isValidRange, onDatesSelected, dateToYMD, cabanaId, allowSelectOccupied, singleSelection]);

  // 🔥 TILE DISABLED - MODIFICADO PARA USAR allowSelectOccupied
  const tileDisabled = useCallback(({ date, view }) => {
    if (view !== 'month') return false;
    
    const currentDate = normalizeDate(date);
    const today = normalizeDate(new Date());
    
    if (!currentDate || !availabilityReady) return true;
    if (currentDate < today) return true;
    
    const dateStr = dateToYMD(date);
    
    // ✅ SOLO BLOQUEAR SI NO SE PERMITE SELECCIONAR OCUPADAS
    if (!allowSelectOccupied && occupiedNights.includes(dateStr)) {
      return true;
    }
    
    return false;
    
  }, [occupiedNights, normalizeDate, dateToYMD, allowSelectOccupied, availabilityReady]);

  // 🎨 Clases CSS - CON past-day
  const tileClassName = useCallback(({ date, view }) => {
    if (view !== 'month') return '';
    
    const classes = [];
    const dateStr = dateToYMD(date);
    const currentDate = normalizeDate(date);
    const today = normalizeDate(new Date());
    
    // DÍAS ANTERIORES A HOY - SIEMPRE GRISES
    if (currentDate && currentDate < today) {
      classes.push('past-day');
    }
    
    if (occupiedNights.includes(dateStr)) {
      classes.push('occupied-night');
    }
    
    if (Array.isArray(dateRange) && dateRange[0] && dateRange[1]) {
      const start = normalizeDate(dateRange[0]);
      const end = normalizeDate(dateRange[1]);
      const current = normalizeDate(date);
      
      if (start && end && current) {
        if (current.getTime() === start.getTime()) {
          classes.push('selected-range-start');
        } else if (current.getTime() === end.getTime()) {
          classes.push('selected-range-end');
        } else if (current > start && current < end) {
          classes.push('selected-range-middle');
        }
      }
    }
    
    return classes.join(' ');
  }, [occupiedNights, dateRange, normalizeDate, dateToYMD]);

  const noches = useMemo(() => {
    if (!Array.isArray(dateRange) || !dateRange[0] || !dateRange[1]) return 0;
    
    const start = normalizeDate(dateRange[0]);
    const end = normalizeDate(dateRange[1]);
    
    if (!start || !end || start >= end) return 0;
    
    const diffTime = Math.abs(end - start);
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }, [dateRange, normalizeDate]);

  if (loading) {
    return (
      <div className="text-center my-3" style={{ minHeight: '350px' }}>
        <Spinner animation="border" size="sm" />
        <p className="mt-2">Cargando disponibilidad...</p>
      </div>
    );
  }

  return (
    <div className={`calendar-container ${showInline ? 'inline-calendar' : ''}`}>
      <Calendar
        onChange={handleDateChange}
        value={dateRange}
        selectRange={!singleSelection}
        tileDisabled={tileDisabled}
        tileClassName={tileClassName}
        minDate={new Date()}
        maxDate={new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)}
        locale="es"
        prev2Label={null}
        next2Label={null}
        nextLabel="›"
        prevLabel="‹"
        minDetail="year"
        navigationLabel={({ date }) => (
          <span className="calendar-month-label">
            {date.toLocaleString('es', { month: 'long' })} {date.getFullYear()}
          </span>
        )}
        formatShortWeekday={(locale, date) => 
          ['D', 'L', 'M', 'M', 'J', 'V', 'S'][date.getDay()]
        }
        showNeighboringMonth={false}
        showFixedNumberOfWeeks={true}
      />
      
      <div className="calendar-messages mt-3">
        {error && (
          <Alert 
            variant="danger" 
            className="d-flex align-items-center py-2"
            onClose={() => setError(null)} 
            dismissible
          >
            <FaExclamationTriangle className="me-2 flex-shrink-0" />
            <small className="flex-grow-1">{error}</small>
          </Alert>
        )}
      </div>
      
      {/* Leyenda siempre visible */}
      <div className="calendar-legend mt-3">
        <div className="d-flex flex-wrap gap-3 justify-content-center small">
          <div className="d-flex align-items-center">
            <div className="legend-color legend-occupied"></div>
            <span>Noche ocupada</span>
          </div>
          <div className="d-flex align-items-center">
            <div className="legend-color legend-selected"></div>
            <span>Seleccionado</span>
          </div>
        </div>
      </div>
      
      {showTotal && Array.isArray(dateRange) && dateRange[0] && dateRange[1] && (
        <div className="calendar-summary mt-3 p-3 bg-light rounded">
          <div className="d-flex justify-content-between">
            <span>Estadía:</span>
            <strong>{noches} noche{noches !== 1 ? 's' : ''}</strong>
          </div>
          {precioPorNoche && (
            <div className="d-flex justify-content-between mt-2">
              <span>Precio estimado:</span>
              <strong>${(precioPorNoche * noches).toLocaleString('es-AR')}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default React.memo(CalendarFull);