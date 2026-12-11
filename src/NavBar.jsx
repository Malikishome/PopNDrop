import React, { useState } from "react";
import ShinyText from "./ShinyText";

const links = [
    { href: "#about", label: "ABOUT" },
    { href: "#offer", label: "SERVICES" },
    { href: "#locations", label: "LOCATIONS" },
    { href: "#form", label: "CONTACT US", className: "border-2 border-white" },
];

function NavBar() {
    const [open, setOpen] = useState(false);

    return (
        <nav className="p-2 font-serif bg-gray-800 shadow-2xl fixed top-0 left-0 right-0 z-50">
            <div>
                <ul className="flex flex-wrap justify-end items-center md:flex-nowrap">
                    <li className="flex p-4 mr-auto items-center font-bold">
                        <ShinyText text="Pop & Drop Vending"
                        speed={2.6}
                        delay={0}
                        shineColor="#ffffff"
                        spread={65}
                        direction="left"
                        yoyo={false}
                        pauseOnHover={false}
                        color="#ffb900"
                         disabled={false} />
                    </li>
                    <li className="md:hidden">
                        <button type="button" className="p-4 text-2xl leading-6 text-amber-400 cursor-pointer" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
                            {open ? "\u2715" : "\u2630"}
                        </button>
                    </li>
                    {links.map((link) => (
                        <li key={link.href} className={`${open ? "flex" : "hidden"} w-full md:flex md:w-auto items-center text-amber-400 font-bold transition hover:bg-white md:hover:scale-105 rounded cursor-pointer ${link.className ?? ""}`}>
                            <a href={link.href} className="w-full p-4" onClick={() => setOpen(false)}>{link.label}</a>
                        </li>
                    ))}
                </ul>
            </div>    
        </nav>
        
    )
}

export default NavBar;