const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const dbPath = path.join(__dirname, 'laboratorio.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error al abrir SQLite:', err.message);
  } else {
    console.log('Base de datos SQLite lista (laboratorio.db)');
  }
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS lecturas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      puesto TEXT NOT NULL,
      temperatura REAL NOT NULL,
      humedad REAL NOT NULL,
      ocupacion INTEGER NOT NULL,
      consumo REAL NOT NULL,
      fecha_hora TEXT NOT NULL
    )
  `);
});

app.post('/api/datos', (req, res) => {
  const { puesto, temperatura, humedad, ocupacion, consumo } = req.body;

  if (
    typeof temperatura !== 'number' ||
    typeof humedad !== 'number' ||
    typeof consumo !== 'number' ||
    isNaN(temperatura) || isNaN(humedad) || isNaN(consumo)
  ) {
    return res.status(400).json({ error: 'Datos numéricos inválidos o incompletos' });
  }

  const ahora = new Date();
  const fechaHoraLocal = `${ahora.toLocaleDateString('es-NI')} ${ahora.toLocaleTimeString('es-NI', { hour12: false })}`;

  const registro = {
    puesto: puesto || 'B107',
    temperatura: Number(temperatura),
    humedad: Number(humedad),
    ocupacion: Number(ocupacion) === 1 ? 1 : 0,
    consumo: Number(consumo),
    fecha_hora: fechaHoraLocal,
    timestamp: ahora.toLocaleTimeString('es-NI', { hour12: false })
  };

  const sql = `
    INSERT INTO lecturas (puesto, temperatura, humedad, ocupacion, consumo, fecha_hora)
    VALUES (?, ?, ?, ?, ?, ?)
  `;

  db.run(
    sql,
    [registro.puesto, registro.temperatura, registro.humedad, registro.ocupacion, registro.consumo, registro.fecha_hora],
    function (err) {
      if (err) {
        console.error('Error insertando en SQLite:', err.message);
        return res.status(500).json({ error: 'Error interno al guardar en base de datos' });
      }

      registro.id = this.lastID;
      console.log(`Guardado [ID ${registro.id}]:`, registro);
      io.emit('lectura_sensores', registro);
      res.status(201).json({ status: 'ok', id: registro.id });
    }
  );
});

app.get('/api/historial', (req, res) => {
  db.all('SELECT * FROM lecturas ORDER BY id ASC', [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Servidor + BD corriendo en http://localhost:${PORT}`);
});