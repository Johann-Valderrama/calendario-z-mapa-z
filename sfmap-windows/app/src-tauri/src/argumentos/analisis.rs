use super::opciones;
use super::utileria::{self, Utileria};
use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "modo", rename_all = "lowercase")]
pub enum Cli {
    Importar { archivo: String },
    Exportar { id: String, salida: String, plantilla: bool },
}

#[derive(Debug, Clone, PartialEq, Default, Serialize)]
pub struct Argumentos {
    pub tema: Option<String>,
    pub pagina: Option<String>,
    pub cli: Option<Cli>,
    pub lateral: bool,
    pub centrar: Option<String>,
    pub vista: Option<String>,
    pub ventana: Option<String>,
    pub utileria: Option<Utileria>,
    pub escena: Option<String>,
}

fn valor_de<'a>(args: &'a [String], opcion: &str, cuantos: usize) -> Option<&'a [String]> {
    let i = args.iter().skip(1).position(|a| a == opcion)? + 1;
    args.get(i + 1..i + 1 + cuantos)
}

impl Argumentos {
    pub fn con_cwd(mut self, cwd: &Path) -> Self {
        let abs = |r: &str| {
            let p = Path::new(r);
            if p.is_absolute() { r.to_string() } else { cwd.join(p).to_string_lossy().into_owned() }
        };
        self.cli = self.cli.map(|c| match c {
            Cli::Importar { archivo } => Cli::Importar { archivo: abs(&archivo) },
            Cli::Exportar { id, salida, plantilla } => Cli::Exportar { id, salida: abs(&salida), plantilla },
        });
        self
    }
}

pub fn analizar(args: &[String]) -> Argumentos {
    let tema = valor_de(args, "--tema", 1).map(|v| v[0].as_str()).filter(|t| matches!(*t, "claro" | "oscuro")).map(String::from);
    let cli = if let Some(v) = valor_de(args, "--portable-import", 1) {
        Some(Cli::Importar { archivo: v[0].clone() })
    } else {
        valor_de(args, "--portable-export", 2).map(|v| Cli::Exportar {
            id: v[0].clone(),
            salida: v[1].clone(),
            plantilla: args.iter().any(|a| a == "--template"),
        })
    };
    let mut pagina = None;
    if cli.is_none() {
        let mut i = 1;
        while i < args.len() {
            let a = &args[i];
            if let Some(o) = opciones::buscar(a) { i += opciones::valores_de(args, i, o) + 1; continue; }
            i += 1;
            if a.starts_with('-') || a.to_ascii_lowercase().ends_with(".sfmap") { continue; }
            if a.chars().count() > 20 { pagina = Some(a.clone()); break; }
        }
    }
    let elegido = |opcion: &str, validos: &[&str]| {
        valor_de(args, opcion, 1).map(|v| v[0].as_str()).filter(|v| validos.contains(v)).map(String::from)
    };
    let utileria = utileria::antes_de_portable(args).or_else(|| if cli.is_none() { utileria::despues_de_portable(args) } else { None });
    Argumentos {
        tema,
        pagina,
        lateral: args.iter().skip(1).any(|a| a == "--lateral"),
        centrar: valor_de(args, "--centrar", 1).map(|v| v[0].clone()),
        vista: elegido("--vista", &["mes", "semana", "cuatro", "dia"]),
        ventana: elegido("--ventana", &["semana", "mes", "trimestre"]),
        utileria,
        escena: valor_de(args, "--escena", 1).map(|v| v[0].clone()),
        cli,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn a(v: &[&str]) -> Vec<String> {
        std::iter::once("sfmap.exe").chain(v.iter().copied()).map(String::from).collect()
    }
    const ID: &str = "5f2c1a3e-9b7d-4c1e-8a55-0123456789ab";

    #[test]
    fn sin_argumentos_no_hay_nada() {
        assert_eq!(analizar(&a(&[])), Argumentos::default());
    }

    #[test]
    fn tema_solo_claro_u_oscuro() {
        assert_eq!(analizar(&a(&["--tema", "oscuro"])).tema.as_deref(), Some("oscuro"));
        assert_eq!(analizar(&a(&["--tema", "claro"])).tema.as_deref(), Some("claro"));
        assert_eq!(analizar(&a(&["--tema", "rosa"])).tema, None);
        assert_eq!(analizar(&a(&["--tema"])).tema, None);
    }

    #[test]
    fn id_de_pagina_es_el_primer_argumento_largo_sin_guion() {
        assert_eq!(analizar(&a(&[ID])).pagina.as_deref(), Some(ID));
        assert_eq!(analizar(&a(&["abc", "--lateral"])).pagina, None);
        assert_eq!(analizar(&a(&["12345678901234567890"])).pagina, None);
        assert_eq!(analizar(&a(&["123456789012345678901"])).pagina.as_deref(), Some("123456789012345678901"));
    }

    #[test]
    fn el_valor_de_una_opcion_no_es_un_id() {
        let r = analizar(&a(&["--local-dir", r"C:\Users\alguien\AppData\Local\Temp\sfmap-e2e", ID]));
        assert_eq!(r.pagina.as_deref(), Some(ID));
        let r = analizar(&a(&["--local-dir", r"C:\Users\alguien\AppData\Local\Temp\sfmap-e2e"]));
        assert_eq!(r.pagina, None);
    }

    #[test]
    fn un_sfmap_es_de_importar_no_una_pagina() {
        assert_eq!(analizar(&a(&[r"C:\Users\alguien\Documentos\mi-plan-de-negocio.sfmap"])).pagina, None);
        assert_eq!(analizar(&a(&[r"C:\Users\alguien\Documentos\MI-PLAN-DE-NEGOCIO.SFMAP"])).pagina, None);
    }

    #[test]
    fn portable_import_toma_el_archivo() {
        let r = analizar(&a(&["--local-dir", "x", "--portable-import", r"C:\a\b.sfmap"]));
        assert_eq!(r.cli, Some(Cli::Importar { archivo: r"C:\a\b.sfmap".into() }));
        assert_eq!(r.pagina, None);
        assert_eq!(analizar(&a(&["--portable-import"])).cli, None);
    }

    #[test]
    fn las_rutas_relativas_del_cli_se_resuelven_contra_la_carpeta_de_trabajo() {
        let base = std::env::temp_dir();
        let cwd = base.join("trabajo");
        let r = analizar(&a(&["--portable-import", "plan.sfmap"])).con_cwd(&cwd);
        assert_eq!(r.cli, Some(Cli::Importar { archivo: cwd.join("plan.sfmap").to_string_lossy().into_owned() }));
        let otra = base.join("otra").join("s.sfmap").to_string_lossy().into_owned();
        let r = analizar(&a(&["--portable-export", ID, &otra])).con_cwd(&cwd);
        assert_eq!(r.cli, Some(Cli::Exportar { id: ID.into(), salida: otra, plantilla: false }));
    }

    #[test]
    fn portable_export_toma_id_salida_y_plantilla() {
        let r = analizar(&a(&["--portable-export", ID, r"C:\o\salida.sfmap"]));
        assert_eq!(r.cli, Some(Cli::Exportar { id: ID.into(), salida: r"C:\o\salida.sfmap".into(), plantilla: false }));
        let r = analizar(&a(&["--portable-export", ID, "s.sfmap", "--template"]));
        assert_eq!(r.cli, Some(Cli::Exportar { id: ID.into(), salida: "s.sfmap".into(), plantilla: true }));
        assert_eq!(analizar(&a(&["--portable-export", ID])).cli, None);
    }

    #[test]
    fn lateral_es_una_bandera_y_centrar_toma_el_siguiente() {
        let r = analizar(&a(&["--lateral", "--centrar", "el-3"]));
        assert!(r.lateral);
        assert_eq!(r.centrar.as_deref(), Some("el-3"));
        let r = analizar(&a(&[ID]));
        assert!(!r.lateral);
        assert_eq!(r.centrar, None);
        assert_eq!(analizar(&a(&["--centrar"])).centrar, None);
    }

    #[test]
    fn escena_toma_el_nombre_que_le_sigue() {
        assert_eq!(analizar(&a(&["--escena", "sonda-tinta"])).escena.as_deref(), Some("sonda-tinta"));
        assert_eq!(analizar(&a(&["--escena"])).escena, None);
        assert_eq!(analizar(&a(&[ID])).escena, None);
    }

    #[test]
    fn el_valor_de_centrar_no_es_una_pagina_aunque_sea_largo() {
        let r = analizar(&a(&["--centrar", "un-id-de-elemento-muy-largo-123", ID]));
        assert_eq!(r.pagina.as_deref(), Some(ID));
        assert_eq!(analizar(&a(&["--centrar", "un-id-de-elemento-muy-largo-123"])).pagina, None);
    }

    #[test]
    fn vista_y_ventana_solo_con_los_valores_del_original() {
        for v in ["mes", "semana", "cuatro", "dia"] {
            assert_eq!(analizar(&a(&["--vista", v])).vista.as_deref(), Some(v));
        }
        assert_eq!(analizar(&a(&["--vista", "trimestre"])).vista, None);
        for v in ["semana", "mes", "trimestre"] {
            assert_eq!(analizar(&a(&["--ventana", v])).ventana.as_deref(), Some(v));
        }
        assert_eq!(analizar(&a(&["--ventana", "cuatro"])).ventana, None);
        assert_eq!(analizar(&a(&["--vista"])).vista, None);
    }

    #[test]
    fn la_utileria_se_analiza_y_su_valor_largo_no_es_una_pagina() {
        let r = analizar(&a(&["--foto", ID, "f.png"]));
        assert_eq!(r.utileria.as_ref().map(|u| u.modo), Some("foto"));
        assert_eq!(r.pagina, None);
        assert_eq!(analizar(&a(&["--medir", ID])).utileria.map(|u| u.modo), Some("medir"));
        assert_eq!(analizar(&a(&["--sonda-dia"])).utileria.map(|u| u.modo), Some("sonda-dia"));
        assert_eq!(analizar(&a(&["--lateral"])).utileria, None);
    }

    #[test]
    fn el_modo_portable_gana_a_los_de_utileria_que_el_original_despacha_despues() {
        let r = analizar(&a(&["--portable-import", "x.sfmap", "--foto", ID, "f.png"]));
        assert!(r.cli.is_some());
        assert_eq!(r.utileria, None);
        let r = analizar(&a(&["--portable-import", "x.sfmap", "--sonda-dia"]));
        assert_eq!(r.utileria.map(|u| u.modo), Some("sonda-dia"));
    }

    #[test]
    fn lo_que_viaja_a_la_web_lleva_los_campos_nuevos() {
        let j = serde_json::to_value(analizar(&a(&["--lateral", "--centrar", "e1", "--vista", "mes", "--piel", "didactica"]))).unwrap();
        assert_eq!(j["lateral"], true);
        assert_eq!(j["centrar"], "e1");
        assert_eq!(j["vista"], "mes");
        assert_eq!(j["utileria"], serde_json::json!({ "modo": "piel", "valores": { "nombre": "didactica" } }));
    }
}
