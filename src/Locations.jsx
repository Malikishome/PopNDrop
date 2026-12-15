import React from "react";
import useScrollEffect from "./useScrollEffect";

const spots = [ // Add the pics for each of the locations
    {
        id: 1,
        name: 'Offices',
        image: '/officeCard.jpg',
    }, 
    {
        id: 2,
        name: 'Gyms',
        image: '/gymCard.jpg',
    },
    {
        id: 3,
        name: 'Apartments',
        image: '/aptCard.jpg',
    }, 
    {
        id: 4,
        name: 'Schools',
        image: '/schoolCard.jpg',
    },
    {
        id: 5,
        name: 'Warehouses',
        image: '/WarehouseCard.jpg',
    },
    {
        id: 6,
        name: 'Hospitals',
        image: '/hospitalsCard.jpg',
    }
]
function Locations() {
    const [ref, visible] = useScrollEffect();

    return (
        <>
        <section id="locations" ref={ref} className={`flex flex-col items-center justify-center scroll-mt-24 py-20 px-4 mx-auto text-center transition duration-1000 ease-in motion-reduce:transition-none motion-reduce:transform-none ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-16"}`}>
            <h2 className="text-4xl font-bold mb-4">Locations</h2>
            <p className="text-xl mb-4">
                We have locations in Orlando, Florida and the surrounding areas.
            </p>
            <div className="grid w-full grid-cols-1 justify-items-center gap-4 md:max-w-[49rem] md:grid-cols-2 lg:max-w-[74rem] lg:grid-cols-3">
                {spots.map((spot) => (
                        <div key={spot.id} className="w-full max-w-96 text-white shadow overflow-hidden transition transform hover:-translate-y-1 hover:shadow-xl hover:scale-105 hover:text-amber-400 duration-300 rounded-xl">
                            <div className="w-full h-48 relative">
                                <img src={spot.image} loading="lazy" className="w-full h-full object-cover" alt={spot.name} />
                                <div className="absolute inset-0 bg-black/40 flex items-center justify-center p-6">
                                    <h3 className="font-bold text-2xl">{spot.name}</h3>
                                </div>
                            </div>
                        </div>
                    ))
                }

            </div>
        </section>
        </>
    );
}

export default Locations;