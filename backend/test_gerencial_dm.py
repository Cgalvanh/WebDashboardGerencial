import sys
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from data_manager import DataManager

print("[*] Instanciando DataManager en WebDashboardGerencial...")
dm = DataManager()
print(f"[*] Sistemas MM: {len(dm.mm_sistemas_dict)}")
print(f"[*] PNs MM: {len(dm.mm_pns_dict)}")
print(f"[*] Relaciones MM: {len(dm.mm_relaciones_list)}")
print(f"[*] KPIs: {dm.mm_kpis}")

data = dm.get_infraestructura_mm_data()
print(f"[*] Data keys: {list(data.keys())}")
print(f"[*] Sistemas count: {len(data['sistemas'])}")
print(f"[*] Patrones count: {len(data['patrones'])}")
print(f"[*] Matriz columnas: {len(data['matriz']['columnas_dir_patron'])}")
print(f"[*] Matriz filas: {len(data['matriz']['filas'])}")
print("[+] ¡Prueba de backend gerencial COMPLETADA EXITOSAMENTE!")
