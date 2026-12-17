import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MapPin } from 'lucide-react';
import { Property } from '../../types';
import { buildMapPins } from '../../utils/propertyMap';
import { StatusBadge } from './StatusBadge';

export function PropertyMapExplorer({ properties }: { properties: Property[] }) {
  const pins = buildMapPins(properties);
  const [selectedId, setSelectedId] = useState<string>(() => pins[0]?.property._id ?? '');
  const activePin = pins.find((p) => p.property._id === selectedId) ?? pins[0];

  if (pins.length === 0) return null;

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-3">
      <div className="relative h-[420px] overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-br from-sky-50 via-indigo-50/40 to-emerald-50 shadow-sm lg:col-span-2">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'linear-gradient(to right, #cbd5e1 1px, transparent 1px), linear-gradient(to bottom, #cbd5e1 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="absolute left-4 top-4 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
          Interactive Map Discovery · {pins.length} listing(s)
        </div>

        {pins.map((pin) => {
          const isSelected = activePin?.property._id === pin.property._id;
          return (
            <button
              key={pin.property._id}
              type="button"
              onClick={() => setSelectedId(pin.property._id)}
              style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-2.5 py-1 text-xs font-bold shadow transition ${
                isSelected
                  ? 'z-20 scale-110 border-indigo-700 bg-indigo-600 text-white'
                  : 'z-10 border-slate-300 bg-white text-slate-800 hover:border-indigo-400 hover:text-indigo-600'
              }`}
            >
              ${(pin.property.monthlyRent ?? pin.property.price).toLocaleString()}
            </button>
          );
        })}
      </div>

      {activePin && (
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">{activePin.property.title}</h3>
              <StatusBadge status={activePin.property.status} />
            </div>
            <p className="flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-indigo-600" />
              {activePin.property.address.street}, {activePin.property.address.city},{' '}
              {activePin.property.address.state}
            </p>
            <p className="text-lg font-bold text-indigo-600">
              ${(activePin.property.monthlyRent ?? activePin.property.price).toLocaleString()}/mo
            </p>
            <p className="text-xs text-slate-600">{activePin.property.description}</p>
            <p className="font-mono text-[11px] text-slate-400">
              Coordinates: {activePin.lat.toFixed(4)}, {activePin.lng.toFixed(4)}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to={`/properties/${activePin.property._id}`}
              className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-indigo-700"
            >
              View Property
            </Link>
            <a
              href={`https://www.openstreetmap.org/?mlat=${activePin.lat}&mlon=${activePin.lng}#map=14/${activePin.lat}/${activePin.lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Open Map <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
