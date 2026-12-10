import sys, os
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE_DIR, 'backend'))

from data_manager import DataManager

dm = DataManager()

def test_infra_filters(divisiones=None, laboratorios=None):
    df_filtered = dm.filter_data(divisiones=divisiones, laboratorios=laboratorios)
    res = dm.get_infraestructura_mm_data(
        df_filtered=df_filtered,
        divisiones=divisiones,
        laboratorios=laboratorios
    )
    print(f"\n--- Prueba: divisiones={divisiones}, laboratorios={laboratorios} ---")
    print(f"Servicios en df_filtered: {len(df_filtered)}")
    print(f"KPIs: {res['kpis']}")
    print(f"Sistemas resultantes: {len(res['sistemas'])}")
    print(f"Patrones resultantes: {len(res['patrones'])}")
    print(f"Relaciones resultantes: {len(res['relaciones'])}")
    if res['sistemas']:
        print(f"Ejemplo primer sistema: {res['sistemas'][0]['nombre']} (Dir {res['sistemas'][0]['direccion']})")

print("Muestra de laboratorios:")
print(dm.transacciones_df[['laboratorio', 'nombre_lab']].drop_duplicates().head(10))

test_infra_filters()
test_infra_filters(divisiones=['Dimensional'])
test_infra_filters(divisiones=["700's"])
first_lab = dm.transacciones_df['laboratorio'].dropna().unique()[0]
test_infra_filters(laboratorios=[first_lab])

