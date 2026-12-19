HASSAN GEOAI - FRONTEND INTEGRATION

Use Node.js 22 or compatible version. Copy your original .env into this folder (do not share it). Run npm ci, then npm start. Open http://localhost:3000/.

Existing server.js, llm_service.js, gis_services.js, map.js and chatbot.js are unchanged. Reference CSS and images are copied. index.html, style.css and frontend.js implement the new layout. package.json was reconstructed from package-lock.json. The supplied reference did not contain fonts; Arial is used. The reference Search Zone is adapted to GIS Layers because the Hassan dataset has no configured Qatar zone service. Clear Map clears selection; Refresh resets to civic amenities. Original NPC logo is retained as supplied, not a claim of affiliation.

Test: open menu, select each layer, clear, refresh; ask count, highlight AVK College, search primary schools, select both or first, and reset map. Live GIS/Groq testing requires your network and credentials. No RAG changes included.
