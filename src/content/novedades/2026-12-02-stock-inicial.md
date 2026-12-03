---
title: «Con stock» ahora pide el stock inicial
date: "2026-12-02"
summary: Al pasar un producto a «Con stock», ahora anotas cuánto hay en cada sucursal y deja de venderse sin tope.
para: dueña
version: "0.1.2"
tipo: arreglo
---

Antes, si un producto que se vendía sin stock lo cambiabas a **Con stock**, se seguía vendiendo sin límite. Ahora, al elegir **Con stock** en la página del producto, te pide el **Stock inicial** de cada sucursal que todavía no lo controlaba. Las que ya lo controlaban muestran su stock y no cambian.

En una sucursal donde trabaja otra persona, ese stock llega como envío: sube cuando lo confirma quien lo recibe.

Al revés, si pasas un producto a **Sin stock** o **Precio al vender**, te pedimos confirmar, porque deja de controlarse en todas sus sucursales.

También arreglamos un error: enviar stock a una sucursal donde trabaja otra persona (al crear un producto, al activar su stock o con **Enviar stock**) no se guardaba.
