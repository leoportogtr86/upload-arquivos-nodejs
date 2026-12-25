const express = require("express");
const multer = require("multer");
const path = require("node:path");
const { mkdirSync } = require("node:fs");
const { randomUUID } = require("node:crypto");

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function createApp({ uploadDir = path.join(__dirname, "uploads"), maxFileBytes = MAX_FILE_BYTES } = {}) {
    mkdirSync(uploadDir, { recursive: true, mode: 0o700 });
    const app = express();
    app.disable("x-powered-by");
    app.use(express.static(path.join(__dirname, "public")));

    const uploads = multer({
        storage: multer.diskStorage({
            destination: uploadDir,
            filename: (req, file, cb) => cb(null, randomUUID())
        }),
        limits: { fileSize: maxFileBytes, files: 1, fields: 0, parts: 1 }
    });

    app.post("/upload", uploads.single("file"), (req, res) => {
        if (!req.file) return res.status(400).type("text/plain").send("Selecione um arquivo.");
        return res.type("text/plain").send(`Arquivo ${req.file.originalname} enviado com sucesso!`);
    });

    app.use((err, req, res, next) => {
        if (err instanceof multer.MulterError) {
            const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
            return res.status(status).type("text/plain").send("Upload recusado: arquivo ou formulário fora dos limites.");
        }
        return res.status(500).type("text/plain").send("Não foi possível concluir o upload.");
    });

    return app;
}

if (require.main === module) {
    const port = Number(process.env.PORT || 3000);
    const host = process.env.HOST || "127.0.0.1";
    createApp().listen(port, host, () => console.log(`Servidor em http://${host}:${port}`));
}

module.exports = { createApp, MAX_FILE_BYTES };
