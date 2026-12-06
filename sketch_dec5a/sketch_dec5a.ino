#define DHTPIN 2      // Pin digital 2 -> DATA del DHT22
#define OCUPPIN 3     // Pin digital 3 -> Switch de ocupación
#define POWERPIN 4    // Pin digital 4 -> Potenciómetro RV1 + capacitor C1

float ultimaTemp = 25.0;
float ultimaHum = 60.0;

bool leerDHT22(float &temperatura, float &humedad) {
  uint8_t datos[5] = {0, 0, 0, 0, 0};

  pinMode(DHTPIN, OUTPUT);
  digitalWrite(DHTPIN, LOW);
  delay(20);
  digitalWrite(DHTPIN, HIGH);
  delayMicroseconds(30);
  pinMode(DHTPIN, INPUT_PULLUP);

  if (pulseIn(DHTPIN, HIGH, 2000) == 0) return false;

  for (int i = 0; i < 40; i++) {
    unsigned long duracion = pulseIn(DHTPIN, HIGH, 1000);
    if (duracion == 0) return false;
    datos[i / 8] <<= 1;
    if (duracion > 45) datos[i / 8] |= 1;
  }

  uint8_t checksum = (datos[0] + datos[1] + datos[2] + datos[3]) & 0xFF;
  if (datos[4] != checksum) return false;

  humedad = ((datos[0] << 8) | datos[1]) * 0.1;
  int16_t rawTemp = ((datos[2] & 0x7F) << 8) | datos[3];
  temperatura = rawTemp * 0.1;
  if (datos[2] & 0x80) temperatura = -temperatura;

  return true;
}

float leerPotenciometroRC() {
  unsigned long sumaTiempo = 0;

  // Promediar 5 ciclos para estabilizar la variación de CPU en Proteus
  for (int i = 0; i < 5; i++) {
    pinMode(POWERPIN, OUTPUT);
    digitalWrite(POWERPIN, LOW);
    delay(20); // Descarga completa de C1 a 0V

    pinMode(POWERPIN, INPUT);
    unsigned long inicio = micros();
    while (digitalRead(POWERPIN) == LOW) {
      if (micros() - inicio > 25000) break;
    }
    sumaTiempo += (micros() - inicio);
  }

  unsigned long tiempoPromedio = sumaTiempo / 5;

  // Rango calibrado de extremo a extremo: 12 us (100% -> 3500 W) a 1800 us (0% -> 0 W)
  long watts = map(tiempoPromedio, 12, 1800, 3500, 0);
  return constrain(watts, 0, 3500);
}

void setup() {
  Serial.begin(9600);
  pinMode(OCUPPIN, INPUT);
  pinMode(DHTPIN, INPUT_PULLUP);
  delay(1000);
}

void loop() {
  float t, h;
  if (leerDHT22(t, h)) {
    ultimaTemp = t;
    ultimaHum = h;
  }

  int ocupado = digitalRead(OCUPPIN);
  float watts = leerPotenciometroRC();

  Serial.print("{\"puesto\":\"LAB-B107\",");
  Serial.print("\"temperatura\":"); Serial.print(ultimaTemp, 1); Serial.print(",");
  Serial.print("\"humedad\":"); Serial.print(ultimaHum, 1); Serial.print(",");
  Serial.print("\"ocupacion\":"); Serial.print(ocupado); Serial.print(",");
  Serial.print("\"consumo\":"); Serial.print(watts, 1);
  Serial.println("}");

  delay(2000);
}