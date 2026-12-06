import CoreGraphics
import Foundation


struct PuntoTinta {
    var x: Double
    var y: Double
    var p: Double
    var ix: Double = 0
    var iy: Double = 0
    var t: Double = -1
}

enum Tinta {

    static func grosorAjustado(_ actual: Double, pasos: Int) -> Double {
        let escalera = RailHerramientas.grosores
        guard let cerca = escalera.enumerated()
            .min(by: { abs($0.element - actual) < abs($1.element - actual) })?.offset
        else { return actual }
        guard pasos != 0 else { return escalera[cerca] }
        let i = abs(escalera[cerca] - actual) < 0.01
            ? cerca + pasos
            : (pasos > 0 ? (escalera[cerca] > actual ? cerca : cerca + 1)
                         : (escalera[cerca] < actual ? cerca : cerca - 1))
        return escalera[max(0, min(escalera.count - 1, i))]
    }


    static let FACTOR_TAMANO = 1.25

    static let TOPE_PRESION = 0.62

    static let ANCHO_MIN = 0.20
    static let ANCHO_MAX = 1.26

    static let CURVA_PRESION = 0.55

    static let VEL_REF = 1500.0
    static let VEL_PESO_CON_PRESION = 0.16
    static let VEL_PESO_SIN_PRESION = 0.62
    static let VEL_BASE_SIN_PRESION = 1.12

    static let ENTRADA_LARGO_PLUMA = 0.5
    static let ENTRADA_SUELO_PLUMA = 0.62
    static let ENTRADA_LARGO_RATON = 1.1
    static let ENTRADA_SUELO_RATON = 0.30
    static let ENTRADA_LARGO_MARCA = 0.30
    static let ENTRADA_SUELO_MARCA = 0.88

    static let PLUMILLA_ALARGUE = 0.85

    static let EPSILON_PRESION = 0.03

    static let HZ_HEREDADO = 60.0

    static let MAX_MUESTRAS = 6000

    static let PULIDO = 0.5

    static let PRESION_SALTO = 0.07

    static let ESQUINA_GRADOS = 65.0


    struct Opciones {
        var grosor: Double = 4
        var marcador: Bool = false
        init(grosor: Double = 4, marcador: Bool = false) {
            self.grosor = grosor
            self.marcador = marcador
        }
    }

    static func diametro(_ o: Opciones) -> Double {
        let g = max(0.5, o.grosor)
        return o.marcador ? g : g * FACTOR_TAMANO
    }

    static func camino(_ entrada: [PuntoTinta], _ o: Opciones) -> CGPath? {
        let d = diametro(o)
        let pts = saneados(entrada)
        guard !pts.isEmpty else { return nil }
        if pts.count == 1 { return disco(pts[0], o, d) }

        var largoTotal = 0.0
        for i in 1..<pts.count { largoTotal += hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) }
        if largoTotal < 0.35 * d {
            var c = pts[0]
            c.x = pts.reduce(0) { $0 + $1.x } / Double(pts.count)
            c.y = pts.reduce(0) { $0 + $1.y } / Double(pts.count)
            c.p = pts.reduce(0) { max($0, $1.p) }
            return disco(c, o, d)
        }

        let ns = nodos(pts, o, d)
        if ns.count < 2 { return disco(pts[0], o, d) }

        var ms = muestrear(ns, paso: paso(d))
        if ms.count < 2 { return disco(pts[0], o, d) }
        pulirMuestras(&ms, radio: PULIDO * d, paso: paso(d))
        let real = presionReal(pts)
        let largoEnt = o.marcador ? ENTRADA_LARGO_MARCA : (real ? ENTRADA_LARGO_PLUMA : ENTRADA_LARGO_RATON)
        let sueloEnt = o.marcador ? ENTRADA_SUELO_MARCA : (real ? ENTRADA_SUELO_PLUMA : ENTRADA_SUELO_RATON)
        aplicarEntradaYSalida(&ms, largo: largoEnt * d, suelo: sueloEnt)

        let borde = contorno(ms)
        guard borde.count >= 3 else { return disco(pts[0], o, d) }
        return caminoSuave(borde)
    }


    private static func saneados(_ e: [PuntoTinta]) -> [PuntoTinta] {
        var out: [PuntoTinta] = []
        out.reserveCapacity(e.count)
        for var q in e {
            guard q.x.isFinite, q.y.isFinite else { continue }
            if !q.p.isFinite { q.p = 0.5 }
            q.p = min(1, max(0, q.p))
            if !q.ix.isFinite { q.ix = 0 }
            if !q.iy.isFinite { q.iy = 0 }
            if let u = out.last, abs(u.x - q.x) < 1e-9, abs(u.y - q.y) < 1e-9 {
                if q.p > out[out.count - 1].p { out[out.count - 1].p = q.p }
                continue
            }
            out.append(q)
        }
        return out
    }


    private struct Nodo {
        var c: CGPoint
        var h: Double
        var ux: Double, uy: Double, e: Double
    }

    static func presionReal(_ pts: [PuntoTinta]) -> Bool {
        guard pts.count >= 4 else { return false }
        var mn = Double.infinity, mx = -Double.infinity
        for q in pts { mn = min(mn, q.p); mx = max(mx, q.p) }
        return mx - mn > EPSILON_PRESION
    }

    private static func nodos(_ pts: [PuntoTinta], _ o: Opciones, _ d: Double) -> [Nodo] {
        let real = presionReal(pts)
        let lamPos = max(0.35, 0.55 * d)
        let lamPre = max(0.50, 0.90 * d)
        let lamVel = max(0.80, 1.40 * d)

        var out: [Nodo] = []
        out.reserveCapacity(pts.count)

        var sx = pts[0].x, sy = pts[0].y
        var pf = pts[0].p
        var vf = 0.0
        var tx = pts[0].ix, ty = pts[0].iy

        for i in 0..<pts.count {
            let q = pts[i]
            if i > 0 {
                let dx = q.x - sx, dy = q.y - sy
                let dist = (dx * dx + dy * dy).squareRoot()
                let a = 1 - exp(-dist / lamPos)
                sx += dx * a
                sy += dy * a

                let paso = max(1e-6, dist)
                let salto = min(1, abs(q.p - pf) / PRESION_SALTO)
                let base = 1 - exp(-paso / lamPre)
                pf += (q.p - pf) * (base + (1 - base) * salto * salto)
                tx += (q.ix - tx) * (1 - exp(-paso / lamPre))
                ty += (q.iy - ty) * (1 - exp(-paso / lamPre))

                let dt = intervalo(pts, i)
                let v = paso / max(1e-4, dt)
                vf += (v - vf) * (1 - exp(-paso / lamVel))
            } else {
                pf = q.p
            }

            let u = min(1, max(0, pf / TOPE_PRESION))
            var f: Double
            if o.marcador {
                f = 0.85 + 0.30 * u
            } else if real {
                f = ANCHO_MIN + (ANCHO_MAX - ANCHO_MIN) * respuesta(u)
            } else {
                f = ANCHO_MIN + (ANCHO_MAX - ANCHO_MIN) * 0.5
            }

            let vn = min(1, max(0, vf / VEL_REF))
            if o.marcador {
                f *= 1 - 0.08 * ese(vn)
            } else if real {
                f *= 1 - VEL_PESO_CON_PRESION * ese(vn)
            } else {
                f *= max(0.42, VEL_BASE_SIN_PRESION - VEL_PESO_SIN_PRESION * ese(vn))
            }

            var e = 1.0, ux = 1.0, uy = 0.0
            let mag = min(1, (tx * tx + ty * ty).squareRoot())
            if mag > 0.02 && !o.marcador {
                e = 1 + PLUMILLA_ALARGUE * pow(mag, 1.25)
                ux = tx / mag
                uy = ty / mag
            }

            out.append(Nodo(c: CGPoint(x: sx, y: sy), h: max(0.05, 0.5 * d * f),
                            ux: ux, uy: uy, e: e))
        }

        if let ult = pts.last, var n = out.last {
            n.c = CGPoint(x: ult.x, y: ult.y)
            out[out.count - 1] = n
        }
        return out
    }

    private static func intervalo(_ pts: [PuntoTinta], _ i: Int) -> Double {
        guard i > 0 else { return 1 / HZ_HEREDADO }
        let a = pts[i - 1].t, b = pts[i].t
        guard a >= 0, b >= a else { return 1 / HZ_HEREDADO }
        return max(1e-4, (b - a) / 1000)
    }

    static func respuesta(_ u: Double) -> Double {
        let s = u * u * (3 - 2 * u)
        return u * (1 - CURVA_PRESION) + s * CURVA_PRESION
    }

    private static func ese(_ t: Double) -> Double {
        let x = min(1, max(0, t))
        return x * x * (3 - 2 * x)
    }


    private struct Muestra {
        var c: CGPoint
        var tx: Double, ty: Double
        var h: Double
        var ux: Double, uy: Double, e: Double
        var s: Double
    }

    private static func paso(_ d: Double) -> Double {
        min(2.4, max(0.5, d / 5))
    }

    private static func esquinas(_ n: [Nodo]) -> [Bool] {
        var e = [Bool](repeating: false, count: n.count)
        guard n.count >= 3 else { return e }
        let cosUmbral = cos(ESQUINA_GRADOS * Double.pi / 180)
        for i in 1..<(n.count - 1) {
            let ax = n[i].c.x - n[i - 1].c.x, ay = n[i].c.y - n[i - 1].c.y
            let bx = n[i + 1].c.x - n[i].c.x, by = n[i + 1].c.y - n[i].c.y
            let la = (ax * ax + ay * ay).squareRoot(), lb = (bx * bx + by * by).squareRoot()
            guard la > 1e-6, lb > 1e-6 else { continue }
            let corto = min(la, lb)
            if corto < 0.9 { continue }
            if (ax * bx + ay * by) / (la * lb) < cosUmbral { e[i] = true }
        }
        return e
    }

    private static func muestrear(_ n: [Nodo], paso: Double) -> [Muestra] {
        var out: [Muestra] = []
        out.reserveCapacity(min(MAX_MUESTRAS, n.count * 8 + 8))
        let esq = esquinas(n)

        var largo = 0.0
        for i in 1..<n.count { largo += hypot(n[i].c.x - n[i - 1].c.x, n[i].c.y - n[i - 1].c.y) }
        let pasoReal = max(paso, largo / Double(MAX_MUESTRAS))

        var s = 0.0
        var ultimo: CGPoint? = nil

        for i in 0..<(n.count - 1) {
            let p1 = n[i].c, p2 = n[i + 1].c
            let p0 = (i > 0 && !esq[i]) ? n[i - 1].c : CGPoint(x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y)
            let p3 = (i + 2 < n.count && !esq[i + 1]) ? n[i + 2].c
                                                      : CGPoint(x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y)
            let (b1, b2) = controles(p0, p1, p2, p3)

            let poli = hypot(b1.x - p1.x, b1.y - p1.y) + hypot(b2.x - b1.x, b2.y - b1.y)
                     + hypot(p2.x - b2.x, p2.y - b2.y)
            let k = min(96, max(1, Int(ceil(poli / pasoReal))))

            for j in 0...k {
                if i > 0 && j == 0 && !esq[i] { continue }
                let t = Double(j) / Double(k)
                let c = bezier(p1, b1, b2, p2, t)
                var (dx, dy) = derivada(p1, b1, b2, p2, t)
                var m = (dx * dx + dy * dy).squareRoot()
                if m < 1e-9 {
                    dx = p2.x - p1.x; dy = p2.y - p1.y
                    m = max(1e-9, (dx * dx + dy * dy).squareRoot())
                }
                let vertice = j == 0 && i > 0 && esq[i]
                if let u = ultimo {
                    let paso2 = hypot(c.x - u.x, c.y - u.y)
                    if paso2 < pasoReal * 0.25 && j != k && !vertice { continue }
                    s += paso2
                }
                ultimo = c

                let w = ese(t)
                let a = n[i], b = n[i + 1]
                out.append(Muestra(c: c, tx: dx / m, ty: dy / m,
                                   h: a.h + (b.h - a.h) * w,
                                   ux: a.ux + (b.ux - a.ux) * w,
                                   uy: a.uy + (b.uy - a.uy) * w,
                                   e: a.e + (b.e - a.e) * w,
                                   s: s))
            }
        }
        return out
    }

    private static func controles(_ p0: CGPoint, _ p1: CGPoint, _ p2: CGPoint, _ p3: CGPoint)
        -> (CGPoint, CGPoint) {
        let a = 0.5
        let d1 = pow(max(1e-9, hypot(p1.x - p0.x, p1.y - p0.y)), a)
        let d2 = pow(max(1e-9, hypot(p2.x - p1.x, p2.y - p1.y)), a)
        let d3 = pow(max(1e-9, hypot(p3.x - p2.x, p3.y - p2.y)), a)

        let n1 = 3 * d1 * (d1 + d2)
        let n2 = 3 * d3 * (d3 + d2)
        let b1 = CGPoint(
            x: (d1 * d1 * p2.x - d2 * d2 * p0.x + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1.x) / n1,
            y: (d1 * d1 * p2.y - d2 * d2 * p0.y + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1.y) / n1)
        let b2 = CGPoint(
            x: (d3 * d3 * p1.x - d2 * d2 * p3.x + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2.x) / n2,
            y: (d3 * d3 * p1.y - d2 * d2 * p3.y + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2.y) / n2)
        return (b1, b2)
    }

    private static func bezier(_ a: CGPoint, _ b: CGPoint, _ c: CGPoint, _ d: CGPoint, _ t: Double) -> CGPoint {
        let u = 1 - t
        let w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t
        return CGPoint(x: a.x * w0 + b.x * w1 + c.x * w2 + d.x * w3,
                       y: a.y * w0 + b.y * w1 + c.y * w2 + d.y * w3)
    }

    private static func derivada(_ a: CGPoint, _ b: CGPoint, _ c: CGPoint, _ d: CGPoint, _ t: Double)
        -> (Double, Double) {
        let u = 1 - t
        let w0 = 3 * u * u, w1 = 6 * u * t, w2 = 3 * t * t
        return ((b.x - a.x) * w0 + (c.x - b.x) * w1 + (d.x - c.x) * w2,
                (b.y - a.y) * w0 + (c.y - b.y) * w1 + (d.y - c.y) * w2)
    }


    private static func pulirMuestras(_ ms: inout [Muestra], radio: Double, paso: Double) {
        let k = min(6, Int((radio / max(1e-6, paso)).rounded()))
        guard k >= 1, ms.count >= 2 * k + 3 else { return }

        var corte = [Bool](repeating: false, count: ms.count)
        for i in 1..<ms.count {
            let a = ms[i - 1], b = ms[i]
            let giro = abs(atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty))
            if giro > 0.3 && hypot(b.c.x - a.c.x, b.c.y - a.c.y) < 0.5 { corte[i] = true }
        }

        var peso = [Double](repeating: 0, count: k + 1)
        for j in 0...k { peso[j] = exp(-Double(j * j) / (2 * Double(k) * Double(k) / 4)) }

        var cortePrevio = [Int](repeating: 0, count: ms.count)
        var corteSiguiente = [Int](repeating: ms.count - 1, count: ms.count)
        var ultimo = 0
        for i in ms.indices { if corte[i] { ultimo = i }; cortePrevio[i] = ultimo }
        var proximo = ms.count - 1
        for i in stride(from: ms.count - 1, through: 0, by: -1) {
            if i + 1 < ms.count && corte[i + 1] { proximo = i }
            corteSiguiente[i] = proximo
        }

        var out = ms
        for i in ms.indices {
            let lo = max(i - k, cortePrevio[i])
            let hi = min(i + k, corteSiguiente[i])
            let alcance = min(i - lo, hi - i)
            guard alcance >= 1 else { continue }
            let borde = min(Double(i), Double(ms.count - 1 - i)) / Double(k)
            let mezcla = min(1, borde)
            var sx = 0.0, sy = 0.0, sw = 0.0
            for j in -alcance...alcance {
                let w = peso[abs(j)]
                sx += ms[i + j].c.x * w; sy += ms[i + j].c.y * w; sw += w
            }
            out[i].c = CGPoint(x: ms[i].c.x + (sx / sw - ms[i].c.x) * mezcla,
                               y: ms[i].c.y + (sy / sw - ms[i].c.y) * mezcla)
        }

        for i in out.indices where !corte[i] && !(i + 1 < out.count && corte[i + 1]) {
            let a = out[max(0, i - 1)].c, b = out[min(out.count - 1, i + 1)].c
            let dx = b.x - a.x, dy = b.y - a.y
            let m = (dx * dx + dy * dy).squareRoot()
            if m > 1e-9 { out[i].tx = dx / m; out[i].ty = dy / m }
        }
        ms = out
    }


    private static func aplicarEntradaYSalida(_ ms: inout [Muestra], largo: Double, suelo: Double) {
        guard let total = ms.last?.s, total > 1e-6, largo > 1e-6 else { return }
        let l = min(largo, total * 0.45)
        for i in ms.indices {
            let a = ese(min(1, ms[i].s / l))
            let b = ese(min(1, (total - ms[i].s) / l))
            ms[i].h *= suelo + (1 - suelo) * min(a, b)
        }
    }


    private static func soporte(_ m: Muestra, _ nx: Double, _ ny: Double) -> Double {
        guard m.e > 1.0001 else { return m.h }
        let r = m.e.squareRoot()
        let a = m.h * r, b = m.h / r
        let cu = nx * m.ux + ny * m.uy
        let cv = -nx * m.uy + ny * m.ux
        return (a * a * cu * cu + b * b * cv * cv).squareRoot()
    }

    private static let SEGMENTOS_TAPA = 16

    private static func contorno(_ ms: [Muestra]) -> [CGPoint] {
        var izq: [CGPoint] = [], der: [CGPoint] = []
        izq.reserveCapacity(ms.count); der.reserveCapacity(ms.count)

        for (i, m) in ms.enumerated() {
            if i > 0 {
                let a = ms[i - 1]
                let cruz = a.tx * m.ty - a.ty * m.tx
                let punto = a.tx * m.tx + a.ty * m.ty
                let giro = atan2(cruz, punto)
                if abs(giro) > 0.3 && hypot(m.c.x - a.c.x, m.c.y - a.c.y) < 0.5 {
                    let pasos = max(2, Int(abs(giro) / 0.22))
                    for k in 1..<pasos {
                        let ang = giro * Double(k) / Double(pasos)
                        let co = cos(ang), si = sin(ang)
                        let tx = a.tx * co - a.ty * si, ty = a.tx * si + a.ty * co
                        var g = m; g.tx = tx; g.ty = ty
                        let nx = -ty, ny = tx
                        let h = soporte(g, nx, ny)
                        izq.append(CGPoint(x: m.c.x + nx * h, y: m.c.y + ny * h))
                        der.append(CGPoint(x: m.c.x - nx * h, y: m.c.y - ny * h))
                    }
                }
            }
            let nx = -m.ty, ny = m.tx
            let h = soporte(m, nx, ny)
            izq.append(CGPoint(x: m.c.x + nx * h, y: m.c.y + ny * h))
            der.append(CGPoint(x: m.c.x - nx * h, y: m.c.y - ny * h))
        }

        var out: [CGPoint] = []
        out.reserveCapacity(izq.count * 2 + SEGMENTOS_TAPA * 2 + 4)
        out.append(contentsOf: izq)
        out.append(contentsOf: tapa(ms[ms.count - 1], entrando: false))
        out.append(contentsOf: der.reversed())
        out.append(contentsOf: tapa(ms[0], entrando: true))
        return out
    }

    private static func tapa(_ m: Muestra, entrando: Bool) -> [CGPoint] {
        let nx = -m.ty, ny = m.tx
        let (ax, ay) = entrando ? (-nx, -ny) : (nx, ny)
        var out: [CGPoint] = []
        out.reserveCapacity(SEGMENTOS_TAPA)
        for k in 1..<SEGMENTOS_TAPA {
            let ang = -Double.pi * Double(k) / Double(SEGMENTOS_TAPA)
            let co = cos(ang), si = sin(ang)
            let dx = ax * co - ay * si
            let dy = ax * si + ay * co
            let h = soporte(m, dx, dy)
            out.append(CGPoint(x: m.c.x + dx * h, y: m.c.y + dy * h))
        }
        return out
    }


    private static func caminoSuave(_ p: [CGPoint]) -> CGPath {
        let cam = CGMutablePath()
        let n = p.count
        func medio(_ a: CGPoint, _ b: CGPoint) -> CGPoint {
            CGPoint(x: (a.x + b.x) / 2, y: (a.y + b.y) / 2)
        }
        cam.move(to: medio(p[n - 1], p[0]))
        for i in 0..<n {
            cam.addQuadCurve(to: medio(p[i], p[(i + 1) % n]), control: p[i])
        }
        cam.closeSubpath()
        return cam
    }

    private static func disco(_ q: PuntoTinta, _ o: Opciones, _ d: Double) -> CGPath {
        let u = min(1, max(0, q.p / TOPE_PRESION))
        let f = o.marcador ? 0.85 + 0.30 * u
                           : max(0.45, ANCHO_MIN + (ANCHO_MAX - ANCHO_MIN) * respuesta(u))
        let r = max(0.15, 0.5 * d * f)
        return CGPath(ellipseIn: CGRect(x: q.x - r, y: q.y - r, width: r * 2, height: r * 2),
                      transform: nil)
    }
}


final class CacheTinta {
    static let compartida = CacheTinta()
    private var mapa: [String: CGPath] = [:]
    private var orden: [String] = []
    private let tope = 512

    func camino(_ clave: String, _ hacer: () -> CGPath?) -> CGPath? {
        if let c = mapa[clave] { return c }
        guard let nuevo = hacer() else { return nil }
        mapa[clave] = nuevo
        orden.append(clave)
        if orden.count > tope {
            let fuera = orden.removeFirst()
            mapa.removeValue(forKey: fuera)
        }
        return nuevo
    }

    func vaciar() { mapa.removeAll(); orden.removeAll() }
}
