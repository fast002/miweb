'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  BorderStyle,
  ImageRun,
  VerticalAlign,
} from 'docx'

interface ImagenCargada {
  buffer: ArrayBuffer
  base64: string
  tipo: 'png' | 'jpg'
}

const ICONOS_COMPETENCIAS = [
  { ruta: '/iconos/comunicacional@8x.png', label: 'Competencia comunicacional' },
  { ruta: '/iconos/matematica@8x.png', label: 'Competencia matemática' },
  { ruta: '/iconos/digital@8x.png', label: 'Competencia digital' },
  { ruta: '/iconos/socioemovionales@8x.png', label: 'Competencia socioemocional' },
]

const ICONOS_INSERCIONES = [
  { ruta: '/iconos/civica@8x.png', label: 'Educación Cívica, Ética e integral' },
  { ruta: '/iconos/sostenible@8x.png', label: 'Educación para el Desarrollo Sostenible' },
  { ruta: '/iconos/socioemocional@8x.png', label: 'Educación Socioemocional' },
  { ruta: '/iconos/financiera@8x.png', label: 'Educación Financiera' },
  { ruta: '/iconos/vial@8x.png', label: 'Educación para la Seguridad Vial y Movilidad Sostenible' },
]

const ICONOS_TRABAJA_CON = [
  '/iconos/comunicacional@8x.png',
  '/iconos/socioemocional@8x.png',
  '/iconos/vial@8x.png',
]

function obtenerGradosSubnivel(cursoOSubnivel: string): string[] {
  const txt = (cursoOSubnivel || '').toLowerCase()
  if (txt.includes('2do') || txt.includes('3ro') || txt.includes('4to') || txt.includes('elemental')) {
    return ['2DO GRADO EGB', '3RO GRADO EGB', '4TO GRADO EGB']
  }
  if (txt.includes('5to') || txt.includes('6to') || txt.includes('7mo') || txt.includes('media')) {
    return ['5TO GRADO EGB', '6TO GRADO EGB', '7MO GRADO EGB']
  }
  if (txt.includes('8vo') || txt.includes('9no') || txt.includes('10mo') || txt.includes('superior')) {
    return ['8VO EGB', '9NO EGB', '10MO EGB']
  }
  if (txt.includes('bgu') || txt.includes('bt') || txt.includes('bachillerato') || txt.includes('1ro') || txt.includes('2do curso')) {
    return ['1RO BGU', '2DO BGU', '3RO BGU']
  }
  return ['2DO GRADO EGB', '3RO GRADO EGB', '4TO GRADO EGB']
}

function crearParrafosMultilinea(texto: string, size = 20, bold = false, color = '000000'): Paragraph[] {
  const lineas = (texto || 'N/A').split('\n')
  return lineas.map(
    (linea) =>
      new Paragraph({
        spacing: { after: 40 },
        children: [new TextRun({ text: linea, size, bold, color })],
      })
  )
}

export default function ImprimirPlanificacionesPage() {
  const router = useRouter()

  const [cargando, setCargando] = useState(true)
  const [exportandoId, setExportandoId] = useState<string | null>(null)
  const [generandoPdfGlobal, setGenerandoPdfGlobal] = useState(false)

  const [docente, setDocente] = useState<any>(null)
  const [institucion, setInstitucion] = useState<any>(null)

  // Planificaciones y Filtros
  const [planificaciones, setPlanificaciones] = useState<any[]>([])
  const [materiasDisponibles, setMateriasDisponibles] = useState<string[]>([])
  const [gradosDisponibles, setGradosDisponibles] = useState<string[]>([])
  const [periodosDisponibles, setPeriodosDisponibles] = useState<string[]>([])

  const [materiaFiltro, setMateriaFiltro] = useState<string>('Todas')
  const [gradoFiltro, setGradoFiltro] = useState<string>('Todos')
  const [modeloFiltro, setModeloFiltro] = useState<string>('Todos')
  const [periodoFiltro, setPeriodoFiltro] = useState<string>('Todos')

  useEffect(() => {
    cargarDatos()
  }, [])

  const cargarDatos = async () => {
    try {
      setCargando(true)
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) {
        router.push('/')
        return
      }

      const { data: perfilDocente } = await supabase
        .from('docentes')
        .select('*, instituciones(*)')
        .eq('id', user.id)
        .maybeSingle()

      if (perfilDocente) {
        setDocente(perfilDocente)
        setInstitucion(perfilDocente.instituciones)
      }

      const { data: planes, error } = await supabase
        .from('planificaciones')
        .select('*')
        .eq('docente_id', user.id)
        .order('created_at', { ascending: false })

      if (!error && planes) {
        setPlanificaciones(planes)

        const mats = Array.from(new Set(planes.map((p) => p.asignatura).filter(Boolean))) as string[]
        setMateriasDisponibles(mats)

        const grs = Array.from(new Set(planes.map((p) => p.grado_curso || p.grado).filter(Boolean))) as string[]
        setGradosDisponibles(grs)

        const periodos = Array.from(
          new Set(planes.map((p) => p.anio_lectivo || perfilDocente?.instituciones?.anio_lectivo_activo).filter(Boolean))
        ) as string[]
        setPeriodosDisponibles(periodos)

        if (perfilDocente?.instituciones?.anio_lectivo_activo) {
          setPeriodoFiltro(perfilDocente.instituciones.anio_lectivo_activo)
        }
      }
    } catch (err) {
      console.error('Error al cargar datos:', err)
    } finally {
      setCargando(false)
    }
  }

  const planificacionesFiltradas = planificaciones.filter((plan) => {
    const cumpleMateria = materiaFiltro === 'Todas' || plan.asignatura === materiaFiltro
    const gradoPlan = plan.grado_curso || plan.grado || ''
    const cumpleGrado = gradoFiltro === 'Todos' || gradoPlan === gradoFiltro
    const cumpleModelo = modeloFiltro === 'Todos' || plan.tipo_modelo === modeloFiltro
    const anioPlan = plan.anio_lectivo || institucion?.anio_lectivo_activo || '2026-2027'
    const cumplePeriodo = periodoFiltro === 'Todos' || anioPlan === periodoFiltro

    return cumpleMateria && cumpleGrado && cumpleModelo && cumplePeriodo
  })

  // Helper para descargar y convertir cualquier URL o ruta pública (/iconos/...) a Buffer + Base64
  const cargarImagenRecurso = async (url: string): Promise<ImagenCargada | null> => {
    if (!url) return null
    try {
      const urlFinal = url.startsWith('http') ? url : encodeURI(url)
      const res = await fetch(urlFinal)
      if (!res.ok) return null
      const blob = await res.blob()
      const buffer = await blob.arrayBuffer()
      const base64: string = await new Promise((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(String(reader.result || ''))
        reader.readAsDataURL(blob)
      })
      const esJpg = url.toLowerCase().includes('.jpg') || url.toLowerCase().includes('.jpeg')
      return { buffer, base64, tipo: esJpg ? 'jpg' : 'png' }
    } catch {
      return null
    }
  }

  const precargarActivosGraficos = async () => {
    const rutasTodas = [
      ...ICONOS_COMPETENCIAS.map((i) => i.ruta),
      ...ICONOS_INSERCIONES.map((i) => i.ruta),
    ]
    const rutasUnicas = Array.from(new Set(rutasTodas))

    const [logoImg, ...iconosImgs] = await Promise.all([
      institucion?.logo_url ? cargarImagenRecurso(institucion.logo_url) : Promise.resolve(null),
      ...rutasUnicas.map((r) => cargarImagenRecurso(r)),
    ])

    const mapaIconos: Record<string, ImagenCargada> = {}
    rutasUnicas.forEach((ruta, idx) => {
      if (iconosImgs[idx]) {
        mapaIconos[ruta] = iconosImgs[idx]!
      }
    })

    return { logoImg, mapaIconos }
  }

  // =========================================================================
  // EXPORTAR A WORD (.DOCX) CON LOGO E ÍCONOS DE COMPETENCIAS E INSERCIONES
  // =========================================================================
  const exportarAWord = async (plan: any) => {
    setExportandoId(plan.id)
    try {
      const { logoImg, mapaIconos } = await precargarActivosGraficos()
      const periodoPlan = plan.anio_lectivo || institucion?.anio_lectivo_activo || '2026-2027'
      const esMultigrado = plan.tipo_modelo === 'multigrado_eje'

      const tableBorders = {
        top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
        bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
        left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
        right: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
        insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
        insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
      }

      const celdaLogo = new TableCell({
        width: { size: 22, type: WidthType.PERCENTAGE },
        verticalAlign: VerticalAlign.CENTER,
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: logoImg
              ? [
                  new ImageRun({
                    data: logoImg.buffer,
                    type: logoImg.tipo,
                    transformation: { width: 54, height: 54 },
                  }),
                ]
              : [new TextRun({ text: 'LOGO', bold: true, size: 18 })],
          }),
        ],
      })

      const crearParrafoConIcono = (rutaIcono: string, etiqueta: string) => {
        const img = mapaIconos[rutaIcono]
        return new Paragraph({
          spacing: { after: 70 },
          children: [
            ...(img
              ? [
                  new ImageRun({
                    data: img.buffer,
                    type: img.tipo,
                    transformation: { width: 18, height: 18 },
                  }),
                  new TextRun({ text: '  ', size: 20 }),
                ]
              : [new TextRun({ text: '• ', bold: true, size: 20 })]),
            new TextRun({ text: etiqueta, bold: true, size: 20 }),
          ],
        })
      }

      let docChildren: any[] = []

      if (!esMultigrado) {
        const destrezasTexto = plan.criterios_evaluacion || plan.criterios || plan.destrezas || 'N/A'
        const indicadoresTexto = plan.indicadores_evaluacion || plan.indicadores || 'N/A'
        const estrategiasTexto = plan.estrategias_dua || plan.estrategias_metodologicas || plan.estrategias || 'N/A'
        const evaluacionTexto = plan.actividades_evaluacion || plan.evaluacion || 'Rúbrica / Cuestionario'

        const encabezadoTable = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: [
                celdaLogo,
                new TableCell({
                  width: { size: 53, type: WidthType.PERCENTAGE },
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: (institucion?.nombre_institucion || 'UNIDAD EDUCATIVA').toUpperCase(),
                          bold: true,
                          size: 24,
                        }),
                      ],
                    }),
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: `CÓDIGO AMIE: ${institucion?.codigo_amie || 'N/A'}`,
                          bold: true,
                          size: 19,
                        }),
                      ],
                    }),
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: `AÑO LECTIVO: ${periodoPlan}`,
                          bold: true,
                          size: 19,
                          color: '1D4ED8',
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 25, type: WidthType.PERCENTAGE },
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({
                          text: 'EL NUEVO ECUADOR',
                          bold: true,
                          italics: true,
                          size: 21,
                          color: '1D4ED8',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 3,
                  shading: { fill: 'F1F5F9' },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: 'PLANIFICACION MICROCURRICULAR POR TRIMESTRE',
                          bold: true,
                          size: 22,
                          color: '1D4ED8',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 3,
                  shading: { fill: 'F1F5F9' },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: 'DATOS INFORMATIVOS:', bold: true, size: 20 })],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 2,
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'SUBNIVEL: ', bold: true, size: 20 }),
                        new TextRun({ text: plan.subnivel || 'Básica Elemental', size: 20 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'PARALELO: ', bold: true, size: 20 }),
                        new TextRun({ text: plan.paralelo || 'A', size: 20 }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 2,
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'DOCENTE: ', bold: true, size: 20 }),
                        new TextRun({ text: `${docente?.nombres || ''} ${docente?.apellidos || ''}`, size: 20 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'FECHA INICIO: ', bold: true, size: 20 }),
                        new TextRun({
                          text: plan.fecha_inicio
                            ? new Date(plan.fecha_inicio + 'T00:00:00').toLocaleDateString()
                            : '--/--/----',
                          size: 20,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 2,
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'GRADO / CURSO: ', bold: true, size: 20 }),
                        new TextRun({ text: plan.grado_curso || plan.grado || 'N/A', size: 20 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'FECHA FIN: ', bold: true, size: 20 }),
                        new TextRun({
                          text: plan.fecha_fin
                            ? new Date(plan.fecha_fin + 'T00:00:00').toLocaleDateString()
                            : '--/--/----',
                          size: 20,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 2,
                  shading: { fill: 'BFDBFE' },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'COMPETENCIAS DEL CURRICULO PRIORIZADO', bold: true, size: 19 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  shading: { fill: 'BFDBFE' },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: 'INSERCIONES CURRICULARES', bold: true, size: 19 })],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 2,
                  children: ICONOS_COMPETENCIAS.map((item) => crearParrafoConIcono(item.ruta, item.label)),
                }),
                new TableCell({
                  children: ICONOS_INSERCIONES.map((item) => crearParrafoConIcono(item.ruta, item.label)),
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 3,
                  shading: { fill: 'F1F5F9' },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: 'APRENDIZAJE DISCIPLINAR', bold: true, size: 20 })],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 3,
                  shading: { fill: 'BFDBFE' },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: `ASIGNATURA: ${plan.asignatura?.toUpperCase() || 'N/A'}`,
                          bold: true,
                          size: 20,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 3,
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: 'OBJETIVOS DE APRENDIZAJE:', bold: true, size: 20 })],
                    }),
                    ...crearParrafosMultilinea(plan.objetivos_aprendizaje || plan.objetivos || 'N/A', 20),
                  ],
                }),
              ],
            }),
          ],
        })

        const iconosTrabajaConRuns: any[] = [
          new TextRun({ text: 'TRABAJA CON:  ', bold: true, size: 17, color: '64748B' }),
        ]
        ICONOS_TRABAJA_CON.forEach((ruta) => {
          const img = mapaIconos[ruta]
          if (img) {
            iconosTrabajaConRuns.push(
              new ImageRun({
                data: img.buffer,
                type: img.tipo,
                transformation: { width: 18, height: 18 },
              }),
              new TextRun({ text: '  ', size: 17 })
            )
          }
        })

        const matrizTable = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  shading: { fill: 'BFDBFE' },
                  width: { size: 24, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({ text: 'DESTREZAS CON CRITERIOS DE DESEMPEÑO', bold: true, size: 18 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  shading: { fill: 'BFDBFE' },
                  width: { size: 24, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: 'INDICADORES DE EVALUACIÓN', bold: true, size: 18 })],
                    }),
                  ],
                }),
                new TableCell({
                  shading: { fill: 'BFDBFE' },
                  width: { size: 35, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: 'ESTRATEGIAS METODOLÓGICAS ACTIVAS (DUA/ERCA)',
                          bold: true,
                          size: 18,
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  shading: { fill: 'BFDBFE' },
                  width: { size: 17, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: 'ACTIVIDADES EVALUATIVAS', bold: true, size: 18 })],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 24, type: WidthType.PERCENTAGE },
                  children: [
                    ...crearParrafosMultilinea(destrezasTexto, 19),
                    new Paragraph({
                      spacing: { before: 120 },
                      children: iconosTrabajaConRuns,
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 24, type: WidthType.PERCENTAGE },
                  children: crearParrafosMultilinea(indicadoresTexto, 19),
                }),
                new TableCell({
                  width: { size: 35, type: WidthType.PERCENTAGE },
                  children: crearParrafosMultilinea(estrategiasTexto, 19),
                }),
                new TableCell({
                  width: { size: 17, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({ children: [new TextRun({ text: 'TÉCNICA:', bold: true, size: 18 })] }),
                    new Paragraph({
                      spacing: { after: 80 },
                      children: [new TextRun({ text: 'Observación / Prueba', size: 18 })],
                    }),
                    new Paragraph({ children: [new TextRun({ text: 'INSTRUMENTO:', bold: true, size: 18 })] }),
                    ...crearParrafosMultilinea(evaluacionTexto, 18),
                  ],
                }),
              ],
            }),
          ],
        })

        const firmasTable = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({ text: '___________________________________\nDOCENTE RESPONSABLE\n', bold: true, size: 19 }),
                        new TextRun({ text: `${docente?.nombres || ''} ${docente?.apellidos || ''}`, size: 19 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: '___________________________________\nAPROBADO POR RECTORADO / DIRECCIÓN\nSello y Firma Oficial',
                          bold: true,
                          size: 19,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })

        docChildren = [
          encabezadoTable,
          new Paragraph({ spacing: { after: 120 } }),
          matrizTable,
          new Paragraph({ spacing: { after: 320 } }),
          firmasTable,
        ]
      } else {
        const gradosSubnivel = obtenerGradosSubnivel(plan.grado_curso || plan.grado || plan.subnivel || '')

        const multigradoHeader = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: [
                celdaLogo,
                new TableCell({
                  columnSpan: 2,
                  width: { size: 78, type: WidthType.PERCENTAGE },
                  verticalAlign: VerticalAlign.CENTER,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({ text: 'MINISTERIO DE EDUCACIÓN', bold: true, size: 26, color: '1D4ED8' }),
                      ],
                    }),
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({ text: 'PLANIFICACIÓN MICROCURRICULAR - MULTIGRADO', bold: true, size: 22 }),
                      ],
                    }),
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      children: [
                        new TextRun({ text: `AÑO LECTIVO: ${periodoPlan}`, bold: true, size: 19, color: '1D4ED8' }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: 3,
                  shading: { fill: 'FEF08A' },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: `EJE TEMÁTICO: ${plan.eje_tematico || '1. El Yo y la Identidad'}`,
                          bold: true,
                          size: 20,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })

        const multigradoMatriz = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  shading: { fill: 'DBEAFE' },
                  width: { size: 18, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({ text: 'DESTREZAS CON CRITERIOS DE DESEMPEÑO', bold: true, size: 17 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  columnSpan: 3,
                  shading: { fill: 'BFDBFE' },
                  width: { size: 36, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({ text: 'INDICADORES DE EVALUACIÓN Y/O LOGRO', bold: true, size: 17 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  columnSpan: 3,
                  shading: { fill: 'DBEAFE' },
                  width: { size: 31, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({ text: 'ORIENTACIONES METODOLÓGICAS (ERCA / DUA)', bold: true, size: 17 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  shading: { fill: 'DBEAFE' },
                  width: { size: 15, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: 'ACTIVIDADES EVALUATIVAS', bold: true, size: 17 })],
                    }),
                  ],
                }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({ shading: { fill: 'DBEAFE' }, children: [new Paragraph({ children: [] })] }),
                ...gradosSubnivel.map(
                  (g) =>
                    new TableCell({
                      shading: { fill: 'BFDBFE' },
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          children: [new TextRun({ text: g, bold: true, size: 16 })],
                        }),
                      ],
                    })
                ),
                ...gradosSubnivel.map(
                  (g) =>
                    new TableCell({
                      shading: { fill: 'DBEAFE' },
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          children: [new TextRun({ text: g, bold: true, size: 16 })],
                        }),
                      ],
                    })
                ),
                new TableCell({ shading: { fill: 'DBEAFE' }, children: [new Paragraph({ children: [] })] }),
              ],
            }),
            new TableRow({
              children: [
                new TableCell({
                  children: [
                    ...crearParrafosMultilinea(plan.criterios_evaluacion || plan.criterios || 'N/A', 18),
                    new Paragraph({
                      spacing: { before: 100 },
                      children: [
                        new TextRun({
                          text: `Subnivel: ${plan.subnivel || 'Básica Media'} | Paralelo: ${plan.paralelo || 'A'}`,
                          bold: true,
                          size: 16,
                          color: '64748B',
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  children: crearParrafosMultilinea(plan.contenido_multigrado?.[0]?.indicadores || 'N/A', 17),
                }),
                new TableCell({
                  children: crearParrafosMultilinea(plan.contenido_multigrado?.[1]?.indicadores || 'N/A', 17),
                }),
                new TableCell({
                  children: crearParrafosMultilinea(plan.contenido_multigrado?.[2]?.indicadores || 'N/A', 17),
                }),
                new TableCell({
                  children: crearParrafosMultilinea(plan.contenido_multigrado?.[0]?.orientaciones || 'N/A', 17),
                }),
                new TableCell({
                  children: crearParrafosMultilinea(plan.contenido_multigrado?.[1]?.orientaciones || 'N/A', 17),
                }),
                new TableCell({
                  children: crearParrafosMultilinea(plan.contenido_multigrado?.[2]?.orientaciones || 'N/A', 17),
                }),
                new TableCell({
                  children: crearParrafosMultilinea(plan.actividades_evaluacion || plan.evaluacion || 'N/A', 17),
                }),
              ],
            }),
          ],
        })

        const firmasMulti = new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: {
            top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({ text: '___________________________________\nDOCENTE RESPONSABLE\n', bold: true, size: 19 }),
                        new TextRun({ text: `${docente?.nombres || ''} ${docente?.apellidos || ''}`, size: 19 }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new TextRun({
                          text: '___________________________________\nAPROBADO POR RECTORADO / DIRECCIÓN\nSello y Firma Oficial',
                          bold: true,
                          size: 19,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        })

        docChildren = [
          multigradoHeader,
          new Paragraph({ spacing: { after: 120 } }),
          multigradoMatriz,
          new Paragraph({ spacing: { after: 320 } }),
          firmasMulti,
        ]
      }

      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                size: { orientation: 'landscape' },
                margin: { top: 600, bottom: 600, left: 600, right: 600 },
              },
            },
            children: docChildren,
          },
        ],
      })

      const blob = await Packer.toBlob(doc)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Planificacion_${(plan.asignatura || 'General').replace(/\s+/g, '_')}_${Date.now()}.docx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(url)
    } catch (err: any) {
      alert('Error al generar documento Word: ' + err.message)
    } finally {
      setExportandoId(null)
    }
  }

  // =========================================================================
  // EXPORTAR A PDF CON LOGO E ÍCONOS GRÁFICOS OFICIALES (MISMO MODELO VISUAL)
  // =========================================================================
  const descargarPlanesPDF = async (listaPlanes: any[], nombreArchivo: string) => {
    if (listaPlanes.length === 0) return
    setGenerandoPdfGlobal(true)

    try {
      const { jsPDF } = await import('jspdf')
      const autoTable = (await import('jspdf-autotable')).default
      const { logoImg, mapaIconos } = await precargarActivosGraficos()

      const doc = new jsPDF('l', 'mm', 'a4')

      listaPlanes.forEach((plan, indexPlan) => {
        if (indexPlan > 0) doc.addPage('a4', 'l')

        const periodoPlan = plan.anio_lectivo || institucion?.anio_lectivo_activo || '2026-2027'
        const esMultigrado = plan.tipo_modelo === 'multigrado_eje'

        if (!esMultigrado) {
          const destrezasTexto = plan.criterios_evaluacion || plan.criterios || plan.destrezas || 'N/A'
          const indicadoresTexto = plan.indicadores_evaluacion || plan.indicadores || 'N/A'
          const estrategiasTexto = plan.estrategias_dua || plan.estrategias_metodologicas || plan.estrategias || 'N/A'
          const evaluacionTexto = plan.actividades_evaluacion || plan.evaluacion || 'Rúbrica / Cuestionario'

          const textoCompConEspacio = ICONOS_COMPETENCIAS.map((i) => `       ${i.label}`).join('\n\n')
          const textoInsConEspacio = ICONOS_INSERCIONES.map((i) => `       ${i.label}`).join('\n\n')

          autoTable(doc, {
            startY: 10,
            theme: 'grid',
            styles: {
              font: 'helvetica',
              fontSize: 7.5,
              cellPadding: 2,
              lineColor: [0, 0, 0],
              lineWidth: 0.25,
              textColor: [0, 0, 0],
            },
            body: [
              [
                { content: '', styles: { cellWidth: 42, minCellHeight: 22 } },
                {
                  content: `${(institucion?.nombre_institucion || 'UNIDAD EDUCATIVA').toUpperCase()}\nCÓDIGO AMIE: ${
                    institucion?.codigo_amie || 'N/A'
                  }\nAÑO LECTIVO: ${periodoPlan}`,
                  styles: { halign: 'center', valign: 'middle', fontStyle: 'bold', fontSize: 8.5 },
                },
                {
                  content: 'EL NUEVO ECUADOR',
                  styles: {
                    halign: 'right',
                    valign: 'middle',
                    fontStyle: 'bolditalic',
                    textColor: [29, 78, 216],
                    fontSize: 9.5,
                    cellWidth: 50,
                  },
                },
              ],
              [
                {
                  content: 'PLANIFICACION MICROCURRICULAR POR TRIMESTRE',
                  colSpan: 3,
                  styles: {
                    halign: 'center',
                    fontStyle: 'bold',
                    fillColor: [241, 245, 249],
                    textColor: [29, 78, 216],
                    fontSize: 8.5,
                  },
                },
              ],
              [
                {
                  content: 'DATOS INFORMATIVOS:',
                  colSpan: 3,
                  styles: { fontStyle: 'bold', fillColor: [241, 245, 249] },
                },
              ],
              [
                { content: `SUBNIVEL: ${plan.subnivel || 'Básica Elemental'}`, colSpan: 2, styles: { fontStyle: 'bold' } },
                { content: `PARALELO: ${plan.paralelo || 'A'}`, styles: { fontStyle: 'bold' } },
              ],
              [
                {
                  content: `DOCENTE: ${docente?.nombres || ''} ${docente?.apellidos || ''}`,
                  colSpan: 2,
                  styles: { fontStyle: 'bold' },
                },
                {
                  content: `FECHA INICIO: ${
                    plan.fecha_inicio ? new Date(plan.fecha_inicio + 'T00:00:00').toLocaleDateString() : '--/--/----'
                  }`,
                  styles: { fontStyle: 'bold' },
                },
              ],
              [
                {
                  content: `GRADO / CURSO: ${plan.grado_curso || plan.grado || 'N/A'}`,
                  colSpan: 2,
                  styles: { fontStyle: 'bold' },
                },
                {
                  content: `FECHA FIN: ${
                    plan.fecha_fin ? new Date(plan.fecha_fin + 'T00:00:00').toLocaleDateString() : '--/--/----'
                  }`,
                  styles: { fontStyle: 'bold' },
                },
              ],
              [
                {
                  content: 'COMPETENCIAS DEL CURRICULO PRIORIZADO',
                  colSpan: 2,
                  styles: { fillColor: [191, 219, 254], fontStyle: 'bold', fontSize: 7.5 },
                },
                {
                  content: 'INSERCIONES CURRICULARES',
                  styles: { fillColor: [191, 219, 254], fontStyle: 'bold', fontSize: 7.5 },
                },
              ],
              [
                {
                  content: textoCompConEspacio,
                  colSpan: 2,
                  styles: { minCellHeight: 33, valign: 'top', fontStyle: 'bold', fontSize: 7.2 },
                },
                {
                  content: textoInsConEspacio,
                  styles: { minCellHeight: 33, valign: 'top', fontStyle: 'bold', fontSize: 7.2 },
                },
              ],
              [
                {
                  content: 'APRENDIZAJE DISCIPLINAR',
                  colSpan: 3,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor: [241, 245, 249] },
                },
              ],
              [
                {
                  content: `ASIGNATURA: ${plan.asignatura?.toUpperCase() || 'N/A'}`,
                  colSpan: 3,
                  styles: { fontStyle: 'bold', fillColor: [191, 219, 254] },
                },
              ],
              [
                {
                  content: `OBJETIVOS DE APRENDIZAJE:\n${plan.objetivos_aprendizaje || plan.objetivos || 'N/A'}`,
                  colSpan: 3,
                  styles: { fontStyle: 'normal' },
                },
              ],
            ],
            didDrawCell: (data) => {
              // Logo Institucional
              if (data.row.index === 0 && data.column.index === 0 && logoImg) {
                doc.addImage(
                  logoImg.base64,
                  logoImg.tipo === 'jpg' ? 'JPEG' : 'PNG',
                  data.cell.x + 12,
                  data.cell.y + 2,
                  18,
                  18
                )
              }
              // Íconos de Competencias
              if (data.row.index === 7 && data.column.index === 0) {
                ICONOS_COMPETENCIAS.forEach((item, idx) => {
                  const img = mapaIconos[item.ruta]
                  if (img) {
                    doc.addImage(
                      img.base64,
                      img.tipo === 'jpg' ? 'JPEG' : 'PNG',
                      data.cell.x + 2,
                      data.cell.y + 1.5 + idx * 6.8,
                      5,
                      5
                    )
                  }
                })
              }
              // Íconos de Inserciones Curriculares
              if (data.row.index === 7 && data.column.index === 2) {
                ICONOS_INSERCIONES.forEach((item, idx) => {
                  const img = mapaIconos[item.ruta]
                  if (img) {
                    doc.addImage(
                      img.base64,
                      img.tipo === 'jpg' ? 'JPEG' : 'PNG',
                      data.cell.x + 2,
                      data.cell.y + 1.5 + idx * 6.5,
                      5,
                      5
                    )
                  }
                })
              }
            },
          })

          autoTable(doc, {
            startY: (doc as any).lastAutoTable.finalY + 2,
            theme: 'grid',
            styles: {
              font: 'helvetica',
              fontSize: 7.2,
              cellPadding: 2,
              lineColor: [0, 0, 0],
              lineWidth: 0.25,
              textColor: [0, 0, 0],
            },
            head: [
              [
                {
                  content: 'DESTREZAS CON CRITERIOS DE DESEMPEÑO',
                  styles: { fillColor: [191, 219, 254], fontStyle: 'bold', halign: 'left' },
                },
                {
                  content: 'INDICADORES DE EVALUACIÓN',
                  styles: { fillColor: [191, 219, 254], fontStyle: 'bold', halign: 'left' },
                },
                {
                  content: 'ESTRATEGIAS METODOLÓGICAS ACTIVAS (DUA/ERCA)',
                  styles: { fillColor: [191, 219, 254], fontStyle: 'bold', halign: 'left' },
                },
                {
                  content: 'ACTIVIDADES EVALUATIVAS',
                  styles: { fillColor: [191, 219, 254], fontStyle: 'bold', halign: 'left' },
                },
              ],
            ],
            body: [
              [
                {
                  content: `${destrezasTexto}\n\nTRABAJA CON:\n`,
                  styles: { cellWidth: 66, minCellHeight: 38, valign: 'top' },
                },
                { content: indicadoresTexto, styles: { cellWidth: 66, valign: 'top' } },
                { content: estrategiasTexto, styles: { cellWidth: 97, valign: 'top' } },
                {
                  content: `TÉCNICA:\nObservación / Prueba\n\nINSTRUMENTO:\n${evaluacionTexto}`,
                  styles: { cellWidth: 40, valign: 'top' },
                },
              ],
            ],
            didDrawCell: (data) => {
              // Íconos "Trabaja con:" al final de la celda de Destrezas
              if (data.section === 'body' && data.row.index === 0 && data.column.index === 0) {
                const baseY = data.cell.y + data.cell.height - 7.5
                ICONOS_TRABAJA_CON.forEach((ruta, idx) => {
                  const img = mapaIconos[ruta]
                  if (img) {
                    doc.addImage(
                      img.base64,
                      img.tipo === 'jpg' ? 'JPEG' : 'PNG',
                      data.cell.x + 25 + idx * 7,
                      baseY,
                      5.5,
                      5.5
                    )
                  }
                })
              }
            },
          })
        } else {
          // MODELO 2: MULTIGRADO EN PDF
          const gradosSubnivel = obtenerGradosSubnivel(plan.grado_curso || plan.grado || plan.subnivel || '')

          autoTable(doc, {
            startY: 10,
            theme: 'grid',
            styles: {
              font: 'helvetica',
              fontSize: 7.5,
              cellPadding: 2,
              lineColor: [0, 0, 0],
              lineWidth: 0.25,
              textColor: [0, 0, 0],
            },
            body: [
              [
                { content: '', styles: { cellWidth: 42, minCellHeight: 22 } },
                {
                  content: `MINISTERIO DE EDUCACIÓN\nPLANIFICACIÓN MICROCURRICULAR - MULTIGRADO\nAÑO LECTIVO: ${periodoPlan}`,
                  styles: { halign: 'right', valign: 'middle', fontStyle: 'bold', fontSize: 9, textColor: [29, 78, 216] },
                },
              ],
              [
                {
                  content: `EJE TEMÁTICO: ${plan.eje_tematico || '1. El Yo y la Identidad'}`,
                  colSpan: 2,
                  styles: { halign: 'center', fontStyle: 'bold', fillColor: [254, 240, 138] },
                },
              ],
            ],
            didDrawCell: (data) => {
              if (data.row.index === 0 && data.column.index === 0 && logoImg) {
                doc.addImage(
                  logoImg.base64,
                  logoImg.tipo === 'jpg' ? 'JPEG' : 'PNG',
                  data.cell.x + 12,
                  data.cell.y + 2,
                  18,
                  18
                )
              }
            },
          })

          autoTable(doc, {
            startY: (doc as any).lastAutoTable.finalY + 2,
            theme: 'grid',
            styles: {
              font: 'helvetica',
              fontSize: 6.8,
              cellPadding: 2,
              lineColor: [0, 0, 0],
              lineWidth: 0.25,
              textColor: [0, 0, 0],
            },
            head: [
              [
                {
                  content: 'DESTREZAS CON CRITERIOS DE DESEMPEÑO',
                  rowSpan: 2,
                  styles: { fillColor: [219, 234, 254], fontStyle: 'bold', halign: 'center', valign: 'middle' },
                },
                {
                  content: 'INDICADORES DE EVALUACIÓN Y/O LOGRO',
                  colSpan: 3,
                  styles: { fillColor: [191, 219, 254], fontStyle: 'bold', halign: 'center' },
                },
                {
                  content: 'ORIENTACIONES METODOLÓGICAS (ERCA / DUA)',
                  colSpan: 3,
                  styles: { fillColor: [219, 234, 254], fontStyle: 'bold', halign: 'center' },
                },
                {
                  content: 'ACTIVIDADES EVALUATIVAS',
                  rowSpan: 2,
                  styles: { fillColor: [219, 234, 254], fontStyle: 'bold', halign: 'center', valign: 'middle' },
                },
              ],
              [
                ...gradosSubnivel.map((g) => ({
                  content: g,
                  styles: { fillColor: [191, 219, 254] as [number, number, number], fontStyle: 'bold' as const, halign: 'center' as const, fontSize: 6.3 },
                })),
                ...gradosSubnivel.map((g) => ({
                  content: g,
                  styles: { fillColor: [219, 234, 254] as [number, number, number], fontStyle: 'bold' as const, halign: 'center' as const, fontSize: 6.3 },
                })),
              ],
            ],
            body: [
              [
                {
                  content: `${plan.criterios_evaluacion || plan.criterios || 'N/A'}\n\nSubnivel: ${
                    plan.subnivel || 'Básica Media'
                  } | Paralelo: ${plan.paralelo || 'A'}`,
                  styles: { cellWidth: 46, valign: 'top' },
                },
                { content: plan.contenido_multigrado?.[0]?.indicadores || 'N/A', styles: { cellWidth: 31, valign: 'top' } },
                { content: plan.contenido_multigrado?.[1]?.indicadores || 'N/A', styles: { cellWidth: 31, valign: 'top' } },
                { content: plan.contenido_multigrado?.[2]?.indicadores || 'N/A', styles: { cellWidth: 31, valign: 'top' } },
                { content: plan.contenido_multigrado?.[0]?.orientaciones || 'N/A', styles: { cellWidth: 31, valign: 'top' } },
                { content: plan.contenido_multigrado?.[1]?.orientaciones || 'N/A', styles: { cellWidth: 31, valign: 'top' } },
                { content: plan.contenido_multigrado?.[2]?.orientaciones || 'N/A', styles: { cellWidth: 31, valign: 'top' } },
                {
                  content: plan.actividades_evaluacion || plan.evaluacion || 'N/A',
                  styles: { cellWidth: 37, valign: 'top' },
                },
              ],
            ],
          })
        }

        // Bloque de Firmas al pie de la página
        const finalY = Math.min(182, (doc as any).lastAutoTable.finalY + 14)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(7.5)
        doc.line(35, finalY, 115, finalY)
        doc.text('DOCENTE RESPONSABLE', 75, finalY + 4, { align: 'center' })
        doc.setFont('helvetica', 'normal')
        doc.text(`${docente?.nombres || ''} ${docente?.apellidos || ''}`, 75, finalY + 8, { align: 'center' })

        doc.setFont('helvetica', 'bold')
        doc.line(180, finalY, 260, finalY)
        doc.text('APROBADO POR RECTORADO / DIRECCIÓN', 220, finalY + 4, { align: 'center' })
        doc.setFont('helvetica', 'normal')
        doc.text('Sello y Firma Oficial', 220, finalY + 8, { align: 'center' })
      })

      doc.save(nombreArchivo)
    } catch (err: any) {
      alert('Error al generar PDF: ' + err.message)
    } finally {
      setGenerandoPdfGlobal(false)
    }
  }

  if (cargando) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-600 border-t-transparent mx-auto mb-4"></div>
          <p className="text-slate-600 font-semibold">Cargando Centro de Impresión Oficial e Histórico...</p>
        </div>
      </div>
    )
  }

  const anioActivoMostrado = periodoFiltro === 'Todos' ? (institucion?.anio_lectivo_activo || '2026-2027') : periodoFiltro
  const esAnioCerrado = institucion?.anos_cerrados?.includes(anioActivoMostrado)

  return (
    <div className="min-h-screen bg-slate-200 p-4 md:p-8">
      <style jsx global>{`
        @media print {
          aside, nav, header, footer {
            display: none !important;
          }
          main {
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
          body {
            background-color: white !important;
          }
        }
      `}</style>

      {/* PANEL DE CONTROL DE FILTROS */}
      <div className="print:hidden max-w-5xl mx-auto space-y-6 mb-8">
        <div className="bg-white p-6 rounded-2xl border border-slate-300 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-800">
              Centro de Impresión Normado e Histórico
            </h1>
            <p className="text-xs text-slate-600 mt-1 font-semibold">
              Docente: <strong>{docente?.nombres} {docente?.apellidos}</strong> | {institucion?.nombre_institucion || 'Unidad Educativa'}
            </p>
          </div>

          <div className="flex gap-2 flex-wrap">
            <button
              onClick={() => router.push('/docente/planificador')}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl border border-slate-300 transition cursor-pointer"
            >
              ← Volver al Dashboard
            </button>

            <button
              onClick={() =>
                descargarPlanesPDF(
                  planificacionesFiltradas,
                  `Planificaciones_${materiaFiltro}_${periodoFiltro}.pdf`.replace(/\s+/g, '_')
                )
              }
              disabled={planificacionesFiltradas.length === 0 || generandoPdfGlobal}
              className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs rounded-xl shadow transition disabled:opacity-50 cursor-pointer"
            >
              {generandoPdfGlobal ? 'Generando PDF...' : 'Descargar Selección PDF'}
            </button>
          </div>
        </div>

        {esAnioCerrado && (
          <div className="bg-amber-50 border border-amber-300 p-4 rounded-2xl text-amber-900 text-xs font-bold flex items-center justify-between">
            <span>
              Estás consultando el archivo histórico del periodo {anioActivoMostrado} (Cerrado y Bloqueado). Las planificaciones se muestran en modo de solo lectura.
            </span>
            <span className="bg-amber-200 px-2.5 py-1 rounded">Modo Histórico</span>
          </div>
        )}

        {/* BARRA DE FILTROS */}
        <div className="bg-white p-5 rounded-2xl border border-slate-300 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-2">1. Año Lectivo (Histórico):</label>
            <select
              value={periodoFiltro}
              onChange={(e) => setPeriodoFiltro(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-indigo-900 bg-indigo-50 outline-none"
            >
              <option value="Todos">Todos los Periodos</option>
              {periodosDisponibles.map((per) => (
                <option key={per} value={per}>
                  Periodo {per} {institucion?.anos_cerrados?.includes(per) ? '(Cerrado)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-2">2. Filtrar por Modelo:</label>
            <select
              value={modeloFiltro}
              onChange={(e) => setModeloFiltro(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 bg-slate-50 outline-none"
            >
              <option value="Todos">Todos los Modelos</option>
              <option value="trimestral_disciplinar">Trimestral Disciplinar (Modelo 1)</option>
              <option value="multigrado_eje">Multigrado por Eje Temático (Modelo 2)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-2">3. Filtrar por Asignatura:</label>
            <select
              value={materiaFiltro}
              onChange={(e) => setMateriaFiltro(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 bg-slate-50 outline-none"
            >
              <option value="Todas">Todas las Materias</option>
              {materiasDisponibles.map((mat) => (
                <option key={mat} value={mat}>{mat}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-2">4. Filtrar por Grado:</label>
            <select
              value={gradoFiltro}
              onChange={(e) => setGradoFiltro(e.target.value)}
              className="w-full p-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 bg-slate-50 outline-none"
            >
              <option value="Todos">Todos los Grados</option>
              {gradosDisponibles.map((gr) => (
                <option key={gr} value={gr}>{gr}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* CONTENEDOR DOCUMENTAL DE IMPRESIÓN */}
      <div className="max-w-5xl mx-auto space-y-8">
        {planificacionesFiltradas.length === 0 ? (
          <div className="print:hidden bg-white p-12 text-center rounded-2xl border border-slate-300">
            <p className="text-slate-500 font-semibold text-sm">
              No se encontraron planificaciones registradas con los filtros y periodo seleccionados.
            </p>
          </div>
        ) : (
          planificacionesFiltradas.map((plan) => {
            const esMultigrado = plan.tipo_modelo === 'multigrado_eje'
            const periodoPlan = plan.anio_lectivo || institucion?.anio_lectivo_activo || '2026-2027'
            const gradosSubnivel = obtenerGradosSubnivel(plan.grado_curso || plan.grado || plan.subnivel || '')

            return (
              <div
                key={plan.id}
                className="relative bg-white p-6 md:p-10 rounded-xl border border-slate-400 shadow-md print:shadow-none print:border-none print:p-0 print:m-0 print:break-after-page text-black font-sans text-xs space-y-4"
              >
                {/* BOTONES DE DESCARGA INDIVIDUAL (PDF Y WORD .DOCX) */}
                <div className="print:hidden flex justify-end gap-2 mb-2">
                  <button
                    onClick={() =>
                      descargarPlanesPDF(
                        [plan],
                        `Planificacion_${(plan.asignatura || 'General').replace(/\s+/g, '_')}.pdf`
                      )
                    }
                    disabled={generandoPdfGlobal}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg shadow transition cursor-pointer disabled:opacity-50"
                  >
                    Descargar PDF
                  </button>
                  <button
                    onClick={() => exportarAWord(plan)}
                    disabled={exportandoId === plan.id}
                    className="bg-green-600 hover:bg-green-700 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg shadow transition cursor-pointer disabled:opacity-50"
                  >
                    {exportandoId === plan.id ? 'Generando Word...' : 'Descargar Word (.docx)'}
                  </button>
                </div>

                {!esMultigrado ? (
                  <div className="border border-black space-y-0">
                    <table className="w-full border-collapse border-b border-black text-center text-xs">
                      <tbody>
                        <tr>
                          <td className="w-1/4 border-r border-black p-2 text-center align-middle">
                            {institucion?.logo_url ? (
                              <img src={institucion.logo_url} alt="Logo" className="w-12 h-12 object-contain mx-auto" />
                            ) : (
                              <span className="font-bold text-[10px]">LOGO</span>
                            )}
                          </td>
                          <td className="w-2/4 border-r border-black p-2 font-bold">
                            <p className="text-sm font-black uppercase">{institucion?.nombre_institucion || 'UNIDAD EDUCATIVA'}</p>
                            <p className="text-[11px] font-bold uppercase mt-1">CÓDIGO AMIE: {institucion?.codigo_amie || 'N/A'}</p>
                            <p className="text-[10px] font-semibold text-blue-900 mt-0.5">AÑO LECTIVO: {periodoPlan}</p>
                          </td>
                          <td className="w-1/4 p-2 text-right font-black italic text-blue-900 text-sm align-middle">
                            EL NUEVO ECUADOR
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <div className="border-b border-black text-center font-black text-sm uppercase py-1 bg-slate-100 text-blue-900">
                      PLANIFICACION MICROCURRICULAR POR TRIMESTRE
                    </div>

                    <div className="border-b border-black font-bold uppercase text-[10px] px-2 py-0.5 bg-slate-100">
                      DATOS INFORMATIVOS:
                    </div>
                    <table className="w-full border-collapse border-b border-black text-xs">
                      <tbody>
                        <tr className="border-b border-black">
                          <td className="w-1/2 border-r border-black px-2 py-1"><strong>SUBNIVEL:</strong> {plan.subnivel || 'Básica Elemental'}</td>
                          <td className="w-1/2 px-2 py-1"><strong>PARALELO:</strong> {plan.paralelo || 'A'}</td>
                        </tr>
                        <tr className="border-b border-black">
                          <td className="w-1/2 border-r border-black px-2 py-1"><strong>DOCENTE:</strong> {docente?.nombres} {docente?.apellidos}</td>
                          <td className="px-2 py-1"><strong>FECHA INICIO:</strong> {plan.fecha_inicio ? new Date(plan.fecha_inicio + 'T00:00:00').toLocaleDateString() : '--/--/----'}</td>
                        </tr>
                        <tr>
                          <td className="w-1/2 border-r border-black px-2 py-1"><strong>GRADO / CURSO:</strong> {plan.grado_curso || plan.grado}</td>
                          <td className="px-2 py-1"><strong>FECHA FIN:</strong> {plan.fecha_fin ? new Date(plan.fecha_fin + 'T00:00:00').toLocaleDateString() : '--/--/----'}</td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="w-full border-collapse border-b border-black text-xs">
                      <thead>
                        <tr className="bg-blue-200 border-b border-black text-[10px] font-bold text-slate-900 uppercase">
                          <th className="w-1/2 border-r border-black p-1 text-left">COMPETENCIAS DEL CURRICULO PRIORIZADO</th>
                          <th className="w-1/2 p-1 text-left">INSERCIONES CURRICULARES</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border-r border-black p-2 align-top text-[11px] space-y-2">
                            {ICONOS_COMPETENCIAS.map((item) => (
                              <div key={item.label} className="flex items-center gap-2">
                                <img src={encodeURI(item.ruta)} alt={item.label} className="w-6 h-6 object-contain" />
                                <span><strong>{item.label}</strong></span>
                              </div>
                            ))}
                          </td>

                          <td className="p-2 align-top text-[11px] space-y-2">
                            {ICONOS_INSERCIONES.map((item) => (
                              <div key={item.label} className="flex items-center gap-2">
                                <img src={encodeURI(item.ruta)} alt={item.label} className="w-6 h-6 object-contain" />
                                <span><strong>{item.label}</strong></span>
                              </div>
                            ))}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <div className="border-b border-black text-center font-bold text-xs uppercase py-1 bg-slate-100">
                      APRENDIZAJE DISCIPLINAR
                    </div>
                    <div className="border-b border-black px-2 py-1 font-bold bg-blue-200 text-xs">
                      ASIGNATURA: {plan.asignatura?.toUpperCase()}
                    </div>
                    <div className="border-b border-black p-2 text-xs">
                      <strong className="block font-bold mb-1">OBJETIVOS DE APRENDIZAJE:</strong>
                      <p className="whitespace-pre-wrap">{plan.objetivos_aprendizaje || plan.objetivos || 'N/A'}</p>
                    </div>

                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-blue-200 border-b border-black text-[10px] font-bold text-slate-900 uppercase">
                          <th className="w-1/4 border-r border-black p-2 text-left">DESTREZAS CON CRITERIOS DE DESEMPEÑO</th>
                          <th className="w-1/4 border-r border-black p-2 text-left">INDICADORES DE EVALUACIÓN</th>
                          <th className="w-1/3 border-r border-black p-2 text-left">ESTRATEGIAS METODOLÓGICAS ACTIVAS (DUA/ERCA)</th>
                          <th className="w-1/6 p-2 text-left">ACTIVIDADES EVALUATIVAS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black">
                        <tr>
                          <td className="border-r border-black p-2 align-top space-y-3">
                            <p className="whitespace-pre-wrap">{plan.criterios_evaluacion || plan.criterios || 'N/A'}</p>

                            <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
                              <span className="text-[10px] font-bold text-slate-500 uppercase">Trabaja con:</span>
                              <div className="flex items-center gap-1.5">
                                {ICONOS_TRABAJA_CON.map((ruta, i) => (
                                  <img key={i} src={encodeURI(ruta)} alt="Competencia" className="w-6 h-6 object-contain" />
                                ))}
                              </div>
                            </div>
                          </td>

                          <td className="border-r border-black p-2 align-top whitespace-pre-wrap">
                            {plan.indicadores_evaluacion || plan.indicadores || 'N/A'}
                          </td>
                          <td className="border-r border-black p-2 align-top font-mono whitespace-pre-wrap leading-relaxed">
                            {plan.estrategias_dua || 'N/A'}
                          </td>
                          <td className="p-2 align-top">
                            <p className="font-bold mb-1">TÉCNICA:</p>
                            <p className="mb-2">Observación / Prueba</p>
                            <p className="font-bold mb-1">INSTRUMENTO:</p>
                            <p className="whitespace-pre-wrap">{plan.actividades_evaluacion || plan.evaluacion || 'Rúbrica / Cuestionario'}</p>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="border border-black space-y-0">
                    <table className="w-full border-collapse border-b border-black text-xs">
                      <tbody>
                        <tr>
                          <td className="w-1/4 border-r border-black p-2 text-center align-middle">
                            {institucion?.logo_url ? (
                              <img src={institucion.logo_url} alt="Logo" className="w-12 h-12 object-contain mx-auto" />
                            ) : (
                              <span className="font-bold text-[10px]">LOGO</span>
                            )}
                          </td>
                          <td className="w-3/4 p-2 text-right">
                            <p className="text-lg font-black uppercase text-blue-900">MINISTERIO DE EDUCACIÓN</p>
                            <p className="text-xs font-bold uppercase">PLANIFICACIÓN MICROCURRICULAR - MULTIGRADO</p>
                            <p className="text-[10px] font-semibold text-blue-900 mt-0.5">AÑO LECTIVO: {periodoPlan}</p>
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <div className="bg-amber-200 border-b border-black text-center font-black text-xs uppercase py-1 text-slate-900">
                      EJE TEMÁTICO: {plan.eje_tematico || '1. El Yo y la Identidad'}
                    </div>

                    <table className="w-full border-collapse text-xs border-black">
                      <thead>
                        <tr className="bg-blue-100 border-b border-black text-[10px] font-bold text-slate-900 uppercase text-center">
                          <th className="border-r border-black p-2 w-[18%] align-middle" rowSpan={2}>
                            DESTREZAS CON CRITERIOS DE DESEMPEÑO
                          </th>
                          <th className="border-r border-black p-1" colSpan={3}>
                            INDICADORES DE EVALUACIÓN Y/O LOGRO
                          </th>
                          <th className="border-r border-black p-1" colSpan={3}>
                            ORIENTACIONES METODOLÓGICAS (ERCA)
                          </th>
                          <th className="p-2 w-[15%] align-middle" rowSpan={2}>
                            ACTIVIDADES EVALUATIVAS
                          </th>
                        </tr>
                        <tr className="bg-blue-200 border-b border-black text-[9px] font-bold text-slate-900 uppercase text-center">
                          {gradosSubnivel.map((g) => (
                            <th key={`ind-h-${g}`} className="border-r border-black p-1 w-[12%]">{g}</th>
                          ))}
                          {gradosSubnivel.map((g) => (
                            <th key={`ori-h-${g}`} className="border-r border-black p-1 w-[10%]">{g}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border-r border-black p-2 align-top text-[11px] space-y-3">
                            <p className="whitespace-pre-wrap">{plan.criterios_evaluacion || plan.criterios || 'N/A'}</p>
                            <div className="pt-2 border-t border-slate-200 text-[10px] font-bold text-slate-600">
                              Subnivel: {plan.subnivel || 'Básica Media'} | Paralelo: {plan.paralelo || 'A'}
                            </div>
                          </td>

                          {plan.contenido_multigrado && Array.isArray(plan.contenido_multigrado) ? (
                            <>
                              <td className="border-r border-black p-2 align-top text-[10px] whitespace-pre-wrap">
                                {plan.contenido_multigrado[0]?.indicadores || 'N/A'}
                              </td>
                              <td className="border-r border-black p-2 align-top text-[10px] whitespace-pre-wrap">
                                {plan.contenido_multigrado[1]?.indicadores || 'N/A'}
                              </td>
                              <td className="border-r border-black p-2 align-top text-[10px] whitespace-pre-wrap">
                                {plan.contenido_multigrado[2]?.indicadores || 'N/A'}
                              </td>
                              <td className="border-r border-black p-2 align-top text-[10px] whitespace-pre-wrap">
                                {plan.contenido_multigrado[0]?.orientaciones || 'N/A'}
                              </td>
                              <td className="border-r border-black p-2 align-top text-[10px] whitespace-pre-wrap">
                                {plan.contenido_multigrado[1]?.orientaciones || 'N/A'}
                              </td>
                              <td className="border-r border-black p-2 align-top text-[10px] whitespace-pre-wrap">
                                {plan.contenido_multigrado[2]?.orientaciones || 'N/A'}
                              </td>
                            </>
                          ) : (
                            <td colSpan={6} className="p-4 text-center italic">Sin desglose multigrado registrado.</td>
                          )}

                          <td className="p-2 align-top text-[10px] whitespace-pre-wrap">
                            {plan.actividades_evaluacion || plan.evaluacion || 'N/A'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* BLOQUE DE FIRMAS NORMADAS */}
                <div className="pt-8 grid grid-cols-2 gap-8 text-center text-[10px] font-bold text-black uppercase">
                  <div className="border-t border-black pt-1">
                    <p>DOCENTE RESPONSABLE</p>
                    <p className="font-normal mt-0.5">{docente?.nombres} {docente?.apellidos}</p>
                  </div>
                  <div className="border-t border-black pt-1">
                    <p>APROBADO POR RECTORADO / DIRECCIÓN</p>
                    <p className="font-normal mt-0.5">Sello y Firma Oficial</p>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}