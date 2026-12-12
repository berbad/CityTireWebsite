import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { services } from '../services.mjs';
import { OpenStatus } from '../Components/Hours';
export default function Service() {
  const { slug } = useParams(),
    service = services.find((s) => s.slug === slug);
  return (
    <article className="mx-auto max-w-3xl px-6 pt-32 pb-24 text-white font-body">
      <Link className="text-gray-300 underline" to="/services">
        ← All tire services
      </Link>
      {service ? (
        <>
          <h1 className="section-heading mt-8 mb-5">{service.title} in Chicago</h1>
          <strong className="text-xl">{service.price}</strong>
          <p className="text-lg text-gray-300 mt-4 mb-6">{service.description}</p>
          <div className="flex flex-wrap gap-3 mb-8">
            <a className="btn-primary" href="tel:7732716009">
              Call (773) 271-6009
            </a>
            <Link to="/contact" className="btn-outline">
              Ask for a quote
            </Link>
          </div>
          <section className="card">
            <h2 className="font-heading text-2xl">Before you visit</h2>
            <p className="mt-3 text-gray-300">{service.detail}</p>
            <h2 className="font-heading text-2xl mt-7">{service.question}</h2>
            <p className="mt-3 text-gray-300">{service.answer}</p>
          </section>
          <div className="mt-8">
            <OpenStatus />
            <p className="mt-2">5112 N Lincoln Ave, Chicago, IL 60625</p>
          </div>
        </>
      ) : (
        <h1 className="mt-8">Service unavailable</h1>
      )}
    </article>
  );
}
