---
trigger: always_on
---

# Reglas del proyecto

## Reglas obligatorias de codigo y estilo

1. Prohibido comentarios: no escribir comentarios en ningun archivo de codigo fuente (`//`, `/* */`, `/** */`, `<!-- -->`, `#` de comentario). El codigo debe ser claro y autodocumentado mediante nombres descriptivos.
2. Prohibido emojis: no usar emojis ni iconos Unicode decorativos en codigo, interfaz de usuario, textos, pruebas, semillas o documentacion. Usar iconos de `lucide-react` en la interfaz.
3. Uso de shadcn/ui y Tailwind CSS: toda la interfaz de usuario debe construirse con componentes de `shadcn/ui` y clases utilitarias de Tailwind CSS. Evitar estilos inline innecesarios o CSS personalizado cuando exista un componente de shadcn/ui o utilidad de Tailwind.
4. Uso correcto de mayusculas: no escribir textos en mayusculas sostenidas ni usar la clase `uppercase` en etiquetas, encabezados, tablas, botones o badges. Usar mayuscula solo donde corresponde gramaticalmente (inicio de oracion, nombres propios como Yape o Peru, simbolo de moneda S/ y siglas oficiales como DNI o API).
5. Precision monetaria: almacenar y operar montos siempre en centimos como enteros (`bigint` / `int`). Prohibido usar `float` o `double` para dinero.
6. Aislamiento multiempresa: toda tabla y consulta operativa debe estar aislada por `company_id` (con políticas RLS en PostgreSQL usando `app.current_company_id`).
7. Idioma técnico en inglés e interfaz en español: todas las tablas, columnas, índices, modelos, enums, servicios, controladores, rutas, propiedades, tipos TypeScript y pruebas deben escribirse en inglés. Todos los textos visibles para el usuario (etiquetas, títulos, mensajes de validación, correos, recibos y portal) deben mantenerse en español con tildes y `ñ`.
