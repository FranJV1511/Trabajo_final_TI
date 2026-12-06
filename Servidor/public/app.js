const socket = io();
const badge = document.getElementById('estado-conexion');
const tablaBody = document.getElementById('tabla-historial');
const selectorHora = document.getElementById('selector-hora');
const btnVolverVivo = document.getElementById('btn-volver-vivo');
const btnExportarCsv = document.getElementById('btn-exportar-csv');
const bannerAlerta = document.getElementById('banner-alerta');

const registrosPorHora = new Map();
let modoHistorico = false;
let ultimaLecturaEnVivo = null;

// Gestión de estado de conexión WebSocket
socket.on('connect', () => {
  if (!modoHistorico) {
    badge.textContent = 'En vivo';
    badge.className = 'badge online';
  }
});

socket.on('disconnect', () => {
  badge.textContent = 'Desconectado';
  badge.className = 'badge';
});

// Configuración de gráfica en tiempo real (Chart.js)
const ctx = document.getElementById('graficaConsumo').getContext('2d');
const grafica = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [{
      label: 'Consumo Eléctrico (W)',
      data: [],
      borderColor: '#38bdf8',
      backgroundColor: 'rgba(56, 189, 248, 0.15)',
      borderWidth: 2,
      tension: 0.3,
      fill: true
    }]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: { min: 0, max: 3600, grid: { color: '#334155' }, ticks: { color: '#94a3b8' } },
      x: { grid: { color: '#334155' }, ticks: { color: '#94a3b8' } }
    },
    plugins: { legend: { labels: { color: '#f8fafc' } } }
  }
});


// Evaluación de umbrales según (RF-05)
function evaluarAlertas(temp, hum, cons) {
  const avisos = [];
  if (temp > 28) {
    avisos.push(`Temperatura Alta (${temp.toFixed(1)} °C)`);
  } else if (temp < 18) {
    avisos.push(`Temperatura Baja (${temp.toFixed(1)} °C)`);
  }

  if (hum > 70) {
    avisos.push(`Humedad Alta (${hum.toFixed(1)} %)`);
  } else if (hum < 40) {
    avisos.push(`Humedad Baja (${hum.toFixed(1)} %)`);
  }

  if (cons > 3000) {
    avisos.push(`Consumo eléctrico elevado (${cons.toFixed(1)} W)`);
  }

  if (avisos.length > 0) {
    bannerAlerta.textContent = 'ALERTA DEL SISTEMA: ' + avisos.join(' | ');
    bannerAlerta.style.display = 'block';
  } else {
    bannerAlerta.style.display = 'none';
  }
}

// Actualiza las 4 tarjetas principales del dashboard
function mostrarEnTarjetas(data, hora) {
  const temp = Number(data.temperatura);
  const hum = Number(data.humedad);
  const cons = Number(data.consumo);
  const ocup = Number(data.ocupacion);

  document.getElementById('puesto').textContent = data.puesto || 'B107';
  document.getElementById('temp').textContent = temp.toFixed(1);
  document.getElementById('hum').textContent = hum.toFixed(1);
  document.getElementById('cons').textContent = cons.toFixed(1);
  document.getElementById('hora').textContent = hora;

  evaluarAlertas(temp, hum, cons);

  const ocupEl = document.getElementById('ocup');
  if (ocup === 1) {
    ocupEl.textContent = 'OCUPADO';
    ocupEl.className = 'card-value ocupado';
  } else {
    ocupEl.textContent = 'DISPONIBLE';
    ocupEl.className = 'card-value libre';
  }
}

// Inspección de un registro histórico por hora
function seleccionarHoraEspecifica(hora) {
  if (hora === 'live') {
    modoHistorico = false;
    selectorHora.value = 'live';
    btnVolverVivo.style.display = 'none';
    badge.textContent = 'En vivo';
    badge.className = 'badge online';
    document.querySelectorAll('#tabla-historial tr').forEach(tr => tr.classList.remove('seleccionada'));
    if (ultimaLecturaEnVivo) {
      mostrarEnTarjetas(ultimaLecturaEnVivo.data, ultimaLecturaEnVivo.hora);
    }
    return;
  }

  const registro = registrosPorHora.get(hora);
  if (!registro) return;

  modoHistorico = true;
  selectorHora.value = hora;
  btnVolverVivo.style.display = 'inline-block';
  badge.textContent = `Histórico (${hora})`;
  badge.className = 'badge historico';

  mostrarEnTarjetas(registro, hora);

  document.querySelectorAll('#tabla-historial tr').forEach(tr => {
    tr.classList.toggle('seleccionada', tr.dataset.hora === hora);
  });
}

selectorHora.addEventListener('change', (e) => {
  seleccionarHoraEspecifica(e.target.value);
});

btnVolverVivo.addEventListener('click', () => {
  seleccionarHoraEspecifica('live');
});

// Exportar toda la base de datos SQLite a CSV compatible con Excel (RF-06)
btnExportarCsv.addEventListener('click', async () => {
  try {
    const res = await fetch('/api/historial');
    const datos = await res.json();
    if (!datos.length) {
      alert('No hay registros disponibles para exportar.');
      return;
    }

    const encabezados = ['ID', 'Fecha_Hora', 'Puesto', 'Temperatura_C', 'Humedad_Pct', 'Ocupacion', 'Consumo_W'];
    const filas = datos.map(r => [
      r.id,
      `"${r.fecha_hora}"`,
      r.puesto,
      Number(r.temperatura).toFixed(1),
      Number(r.humedad).toFixed(1),
      Number(r.ocupacion) === 1 ? 'Ocupado' : 'Disponible',
      Number(r.consumo).toFixed(1)
    ].join(';'));

    const contenidoCsv = '\uFEFFsep=;\n' + [encabezados.join(';'), ...filas].join('\n');
    const blob = new Blob([contenidoCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `historial_B107_${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert('Error al exportar los datos históricos.');
  }
});

function registrarOpcionHora(data, hora) {
  if (!registrosPorHora.has(hora)) {
    const opcion = document.createElement('option');
    opcion.value = hora;
    opcion.textContent = `${hora} (${Number(data.temperatura).toFixed(1)}°C | ${Number(data.consumo).toFixed(0)}W)`;
    selectorHora.insertBefore(opcion, selectorHora.children[1] || null);
  }
  registrosPorHora.set(hora, data);
}

function agregarFilaTabla(data, hora) {
  const fila = document.createElement('tr');
  fila.dataset.hora = hora;
  const estadoTexto = Number(data.ocupacion) === 1 ? 'Ocupado' : 'Disponible';
  fila.innerHTML = `
    <td>${hora}</td>
    <td>${data.puesto}</td>
    <td>${Number(data.temperatura).toFixed(1)} °C</td>
    <td>${Number(data.humedad).toFixed(1)} %</td>
    <td>${estadoTexto}</td>
    <td>${Number(data.consumo).toFixed(1)} W</td>
  `;
  fila.addEventListener('click', () => seleccionarHoraEspecifica(hora));
  tablaBody.prepend(fila);
  if (tablaBody.children.length > 15) {
    tablaBody.removeChild(tablaBody.lastChild);
  }
}

function procesarLectura(data, hora, esNuevaEnVivo = true) {
  registrarOpcionHora(data, hora);
  agregarFilaTabla(data, hora);

  if (grafica.data.labels.length >= 15) {
    grafica.data.labels.shift();
    grafica.data.datasets[0].data.shift();
  }
  grafica.data.labels.push(hora);
  grafica.data.datasets[0].data.push(Number(data.consumo));
  grafica.update();

  if (esNuevaEnVivo) {
    ultimaLecturaEnVivo = { data, hora };
  }

  if (!modoHistorico) {
    mostrarEnTarjetas(data, hora);
  }
}

// Carga inicial del historial guardado en SQLite
fetch('/api/historial')
  .then(res => res.json())
  .then(historial => {
    historial.forEach((item, index) => {
      const hora = item.fecha_hora.split(' ')[1] || item.fecha_hora;
      const esUltimo = index === historial.length - 1;
      procesarLectura(item, hora, esUltimo);
    });
  });

// Recepción de lecturas en vivo vía Socket.IO
socket.on('lectura_sensores', (data) => {
  const hora = data.timestamp || new Date().toLocaleTimeString();
  procesarLectura(data, hora, true);
});