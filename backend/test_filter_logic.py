import sys, os
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE_DIR, 'backend'))

from data_manager import DataManager

dm = DataManager()
print(f"Total sistemas sin filtro: {len(dm.mm_sistemas_dict)}")
print(f"Total PNs sin filtro: {len(dm.mm_pns_dict)}")

# Probar filtro por division 'Dimensional' (740)
# Vamos a ver qué divisiones tiene excel_divisiones_map
print("excel_divisiones_map:", dm.excel_divisiones_map)

# Probar get_filtered_df_from_request con divisiones=['Dimensional']
df_dim = dm.filter_data(divisiones=['Dimensional'])
print(f"Servicios de Dimensional: {len(df_dim)}")

# Obtener sistemas involucrados en df_dim
sist_en_dim = set()
for _, r in df_dim.iterrows():
    cis = r['clave_servicio']
    for s in dm.service_to_systems.get(cis, []):
        sist_en_dim.add(s['nombre'])
print(f"Sistemas en servicios de Dimensional: {len(sist_en_dim)}")

# En vSistemaPatron, cuantos sistemas tienen direccion '740'
sist_dir_740 = [s for s in dm.mm_sistemas_dict.values() if s['direccion'] == '740']
print(f"Sistemas en vSistemaPatron con direccion 740: {len(sist_dir_740)}")
