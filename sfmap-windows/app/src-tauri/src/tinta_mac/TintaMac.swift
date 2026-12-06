import AppKit

enum RailHerramientas {
    static let grosores: [Double] = [1, 2, 3, 4, 6, 9, 13, 18, 26]
}

struct TrazoNativo {
    var grosor: Double
    var marcador: Bool
    var color: CGColor
    var cx: Double, cy: Double, zoom: Double
    var ancho: Double, alto: Double
    var ox: Double, oy: Double
}

private struct Crudo {
    var vista: CGPoint
    var presion: Double
    var tableta: Bool
    var inclinacion: NSPoint
    var instante: TimeInterval
}

final class CapaTinta: NSView {
    var puntos: [PuntoTinta] = []
    var trazo: TrazoNativo?

    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func draw(_ dirtyRect: NSRect) {
        guard let t = trazo, let ctx = NSGraphicsContext.current?.cgContext,
              let cam = Tinta.camino(puntos, Tinta.Opciones(grosor: t.grosor, marcador: t.marcador))
        else { return }
        ctx.saveGState()
        ctx.translateBy(x: t.ox + t.ancho / 2, y: t.oy + t.alto / 2)
        ctx.scaleBy(x: t.zoom, y: t.zoom)
        ctx.translateBy(x: -t.cx, y: -t.cy)
        ctx.setAlpha(t.marcador ? 0.35 : 1)
        ctx.setFillColor(t.color)
        ctx.addPath(cam)
        ctx.fillPath(using: .winding)
        ctx.restoreGState()
    }
}

final class TintaMac {
    static var actual: TintaMac?

    private weak var web: NSView?
    private let capa: CapaTinta
    private var monitor: Any?
    var armado: TrazoNativo?
    private var confirmado = false
    private var enTrazo = false
    private var inicioTrazo: TimeInterval = 0
    private var crudos: [Crudo] = []

    init(web: NSView) {
        self.web = web
        capa = CapaTinta(frame: web.frame)
        capa.autoresizingMask = [.width, .height]
        if let padre = web.superview {
            padre.addSubview(capa, positioned: .above, relativeTo: web)
        } else {
            capa.frame = web.bounds
            web.addSubview(capa)
        }
        monitor = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseDragged, .leftMouseUp]) { [weak self] e in
            self?.recibir(e)
            return e
        }
    }

    private func recibir(_ e: NSEvent) {
        switch e.type {
        case .leftMouseDown:
            guard let t = armado, let web, e.window === web.window else { return }
            let v = enVista(e)
            guard v.x >= 0, v.y >= 0, v.x <= web.bounds.width, v.y <= web.bounds.height else { return }
            cancelar()
            enTrazo = true
            NSEvent.isMouseCoalescingEnabled = false
            inicioTrazo = e.timestamp
            capa.trazo = t
            agregar(e)
        case .leftMouseDragged:
            if enTrazo { agregar(e) }
        case .leftMouseUp:
            guard enTrazo else { return }
            enTrazo = false
            NSEvent.isMouseCoalescingEnabled = true
            if !confirmado { esconder() }
        default:
            break
        }
    }

    private func enVista(_ e: NSEvent) -> CGPoint {
        guard let web else { return .zero }
        var v = web.convert(e.locationInWindow, from: nil)
        if !web.isFlipped { v.y = web.bounds.height - v.y }
        return v
    }

    private func agregar(_ e: NSEvent) {
        let tableta = e.subtype == .tabletPoint
        let c = Crudo(vista: enVista(e), presion: Double(e.pressure), tableta: tableta,
                      inclinacion: tableta ? e.tilt : .zero, instante: e.timestamp)
        crudos.append(c)
        if let t = capa.trazo { sumar(c, t) }
    }

    private func sumar(_ c: Crudo, _ t: TrazoNativo) {
        let w = CGPoint(x: (c.vista.x - t.ox - t.ancho / 2) / t.zoom + t.cx,
                        y: (c.vista.y - t.oy - t.alto / 2) / t.zoom + t.cy)
        let q = puntoDePluma(c, w)
        if let u = capa.puntos.last, hypot(q.x - u.x, q.y - u.y) < 0.3, abs(q.p - u.p) < 0.02 { return }
        capa.puntos.append(q)
        capa.needsDisplay = true
    }

    private func puntoDePluma(_ e: Crudo, _ w: CGPoint) -> PuntoTinta {
        var q = PuntoTinta(x: redondear(w.x, 2), y: redondear(w.y, 2),
                           p: redondear(e.presion, 4))
        q.t = redondear(max(0, (e.instante - inicioTrazo) * 1000), 1)
        if e.tableta {
            let t = e.inclinacion
            q.ix = redondear(Double(t.x), 4)
            q.iy = redondear(-Double(t.y), 4)
        }
        return q
    }

    private func redondear(_ v: Double, _ d: Int) -> Double {
        let f = pow(10.0, Double(d))
        return (v * f).rounded() / f
    }

    func confirmar(_ t: TrazoNativo) {
        confirmado = true
        capa.trazo = t
        capa.puntos = []
        for c in crudos { sumar(c, t) }
        capa.needsDisplay = true
    }

    func terminar() -> [PuntoTinta] { confirmado ? capa.puntos : [] }

    func rechazar() {
        if !confirmado { cancelar() }
    }

    func ocultar() {
        if !enTrazo { cancelar() }
    }

    func cancelar() {
        confirmado = false
        crudos.removeAll()
        esconder()
    }

    private func esconder() {
        capa.puntos = []
        capa.trazo = nil
        capa.needsDisplay = true
    }
}

private func enPrincipal<T>(_ f: () -> T) -> T {
    Thread.isMainThread ? f() : DispatchQueue.main.sync(execute: f)
}

@_cdecl("sfmap_tinta_instalar")
public func sfmap_tinta_instalar(_ web: UnsafeMutableRawPointer) {
    enPrincipal {
        guard TintaMac.actual == nil else { return }
        TintaMac.actual = TintaMac(web: Unmanaged<NSView>.fromOpaque(web).takeUnretainedValue())
    }
}

private func trazoDe(_ v: UnsafePointer<Double>) -> TrazoNativo {
    TrazoNativo(grosor: v[0], marcador: v[1] != 0, color: CGColor(srgbRed: v[2], green: v[3], blue: v[4], alpha: v[5]),
                cx: v[6], cy: v[7], zoom: v[8], ancho: v[9], alto: v[10], ox: v[11], oy: v[12])
}

@_cdecl("sfmap_tinta_armar")
public func sfmap_tinta_armar(_ trazo: UnsafePointer<Double>?) {
    let t = trazo.map(trazoDe)
    enPrincipal { TintaMac.actual?.armado = t }
}

@_cdecl("sfmap_tinta_confirmar")
public func sfmap_tinta_confirmar(_ trazo: UnsafePointer<Double>) {
    let t = trazoDe(trazo)
    enPrincipal { TintaMac.actual?.confirmar(t) }
}

@_cdecl("sfmap_tinta_terminar")
public func sfmap_tinta_terminar(_ salida: UnsafeMutablePointer<Double>?, _ cabe: Int) -> Int {
    enPrincipal {
        let pts = TintaMac.actual?.terminar() ?? []
        if let salida, cabe >= pts.count {
            for (i, q) in pts.enumerated() {
                let s = salida + i * 6
                s[0] = q.x; s[1] = q.y; s[2] = q.p; s[3] = q.ix; s[4] = q.iy; s[5] = q.t
            }
        }
        return pts.count
    }
}

@_cdecl("sfmap_tinta_rechazar")
public func sfmap_tinta_rechazar() {
    enPrincipal { TintaMac.actual?.rechazar() }
}

@_cdecl("sfmap_tinta_ocultar")
public func sfmap_tinta_ocultar() {
    enPrincipal { TintaMac.actual?.ocultar() }
}

@_cdecl("sfmap_tinta_cancelar")
public func sfmap_tinta_cancelar() {
    enPrincipal { TintaMac.actual?.cancelar() }
}
