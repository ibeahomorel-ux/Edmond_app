/* Icônes professionnelles : bibliothèque Lucide, via react-icons (https://react-icons.github.io/react-icons/icons/lu/) */
import {
  LuReceiptText, LuLayoutDashboard, LuHistory, LuLogOut, LuPrinter, LuTrash2, LuWallet, LuShoppingCart, LuPackage,
  LuBedDouble, LuBedSingle, LuCrown, LuSofa, LuMartini, LuCoffee, LuBeer, LuCupSoda, LuGlassWater, LuCitrus, LuSalad,
  LuSandwich, LuPizza, LuFish, LuIceCreamCone, LuCookie, LuSoup, LuCakeSlice, LuBeef, LuUtensilsCrossed, LuCherry, LuLeaf,
  LuNut, LuApple, LuWine, LuDonut, LuCroissant, LuUtensils, LuConciergeBell, LuUmbrella,
} from "react-icons/lu";

export {
  LuUser as IcUser, LuCalendar as IcCalendar, LuClock as IcClock, LuSearch as IcSearch, LuEye as IcEye, LuEyeOff as IcEyeOff,
  LuArrowRight as IcArrowRight, LuArrowLeft as IcArrowLeft, LuChevronLeft as IcPrev, LuChevronRight as IcNext, LuX as IcX,
  LuMinus as IcMinus, LuPlus as IcPlus, LuPrinter as IcPrinter, LuTrash2 as IcTrash, LuConciergeBell as IcReception,
  LuMartini as IcLounge, LuUmbrella as IcTerrasse, LuUsers as IcUsers, LuBedDouble as IcBed, LuChartColumn as IcChart, LuWallet as IcWallet, LuReceiptText as IcReceipt, LuShoppingCart as IcCart, LuInfo as IcInfo, LuChevronDown as IcDown, LuCheck as IcCheck, LuLayoutGrid as IcGrid, LuPackage as IcBox, LuActivity as IcActivity, LuLogOut as IcLogout,
} from "react-icons/lu";

export const NAV_ICONS = { fact: LuReceiptText, dash: LuLayoutDashboard, hist: LuHistory, logout: LuLogOut };
export const KPI_ICONS = { wallet: LuWallet, cart: LuShoppingCart, package: LuPackage };

const BY_NAME = {
  "Cocktail Maison": LuMartini, "Jus Naturel": LuCitrus, "Café Expresso": LuCoffee, "Brochette Mixte": LuBeef, "Eau Minérale": LuGlassWater,
  "Coca-Cola": LuCupSoda, "Smoothie Fruits": LuCherry, "Tarte Dessert": LuCakeSlice, "Salade Composée": LuSalad, "Burger Maison": LuSandwich,
  "Frites": LuUtensilsCrossed, "Soupe du Jour": LuSoup, "Glace Vanille": LuIceCreamCone, "Bière locale": LuBeer, "Pizza": LuPizza,
  "Poisson grillé": LuFish, "Crêpe": LuCroissant, "Thé": LuLeaf, "Cacahuètes": LuNut, "Fruits frais": LuApple, "Vin rouge": LuWine,
  "Sandwich": LuSandwich, "Beignets": LuDonut, "Brownie": LuCookie,
};
const BY_ROOM = { Standard: LuBedSingle, Confort: LuBedDouble, Suite: LuSofa, VIP: LuCrown };

/* Icône d’un produit ou d’une chambre, d’après son nom (ex. « Standard 104 », « Cocktail Maison ») */
export function ProductIcon({ name, ...rest }) {
  const I = BY_NAME[name] || BY_ROOM[String(name).split(" ")[0]] || LuUtensils;
  return <I aria-hidden="true" {...rest} />;
}
