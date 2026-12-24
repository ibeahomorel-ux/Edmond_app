import { createContext, useContext } from "react";

/* Données d’amorçage fournies par le backend (établissement + espaces), disponibles dans tous les composants */
export const BootContext = createContext({ hotel: null, spaces: [] });
export const useHotel = () => useContext(BootContext).hotel;
export const useSpaces = () => useContext(BootContext).spaces;
