import json
import time
import serial
import requests


PUERTO_COM = "COM2"
BAUDIOS = 9600
URL_SERVIDOR = "http://localhost:3000/api/datos"


def iniciar_puente():
    while True:
        try:
            print(f"Conectando a {PUERTO_COM} a {BAUDIOS} baudios...")
            with serial.Serial(PUERTO_COM, BAUDIOS, timeout=2) as ser:
                print("Conexión serial establecida. Esperando datos de Proteus...")
                while True:
                    linea = ser.readline().decode("utf-8", errors="ignore").strip()
                    if not linea:
                        continue

                    try:
                        datos = json.loads(linea)
                        respuesta = requests.post(URL_SERVIDOR, json=datos, timeout=2)
                        print(f"Enviado -> {datos} | HTTP {respuesta.status_code}")
                    except json.JSONDecodeError:
                        print(f"Trama incompleta ignorada: {linea}")
                    except requests.RequestException as e:
                        print(f"Error enviando a Node.js (verifica que node server.js esté corriendo): {e}")

        except serial.SerialException as e:
            print(f"No se pudo abrir {PUERTO_COM}: {e}. Reintentando en 3 segundos...")
            time.sleep(3)


if __name__ == "__main__":
    iniciar_puente()