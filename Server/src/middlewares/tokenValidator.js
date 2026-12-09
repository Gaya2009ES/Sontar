import { verifyAuthToken } from "../utils/authCrypto.js";

export default function validateToken(req, res, next) {
    const authHeader = req.headers["authorization"];
    if (!authHeader || typeof authHeader !== "string") {
        return res.status(401).json({
            status: 401,
            message: "Acceso denegado: Token no proporcionado",
            data: null,
        });
    }

    const parts = authHeader.split(" ");
    const token = parts.length === 2 && parts[0].toLowerCase() === "bearer" ? parts[1].trim() : null;

    if (!token) {
        return res.status(401).json({
            status: 401,
            message: "Acceso denegado: Formato de token inválido",
            data: null,
        });
    }

    try {
        const decoded = verifyAuthToken(token);
        req.user = decoded;
        next();
    } catch {
        return res.status(403).json({
            status: 403,
            message: "Token inválido o expirado",
            data: null,
        });
    }
}
